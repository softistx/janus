/**
 * The Lua scripts, **one per port method** — the two claims are in
 * `claim-scripts.ts`. A script is atomic: Redis runs
 * nothing else while it does, which is what the port asks of every method —
 * and what makes a claim one step, so two claims running at once never
 * answer one delivery.
 *
 * The layout, every key built inside the script from `ARGV[1]`, the prefix:
 *
 * | Key | Type | Holds |
 * | --- | --- | --- |
 * | `{p}delivery:{id}` | hash | `eventId type occurredAt endpoint attempts lease`, then `userId userType` — plus `provider` on a social event — for a user event, or `data` (JSON) for a generic one; and `status error` once an attempt failed |
 * | `{p}due:{endpoint}` | sorted set | one member per delivery id, scored by when it is due — or, while claimed, when its lease ends |
 * | `{p}endpoints` | set | the endpoint ids with deliveries waiting: what an orphan claim walks |
 * | `{p}cursor` | string | the endpoint the last orphan claim took its first delivery from: the next one starts after it |
 * | `{p}leased:{endpoint}` | sorted set | with `maxInFlight` only: one member per delivery id claimed, scored by when its lease ends |
 * | `{p}groups` | hash | with `groupOf` only: each endpoint's group, while it has deliveries waiting |
 * | `{p}members:{group}` | set | with `groupOf` only: the endpoints of the group with deliveries waiting |
 *
 * A key's name depends on the arguments — a delivery's key on its endpoint —
 * so the keys are not declared up front. That is why Redis Cluster is not
 * supported: one script may touch keys of more than one slot.
 *
 * Dates travel as milliseconds since the epoch, passed in by the caller —
 * never Redis's `TIME` — and `null` as `''`. An `error` of `''` is read as
 * `null` too: a failure is named by its class, never the empty string.
 */

/**
 * An endpoint with no delivery left leaves every index: the set of
 * endpoints, its claimed set, and its group.
 */
export const FORGET = `
local function forget(p, endpoint)
	redis.call('SREM', p .. 'endpoints', endpoint)
	redis.call('DEL', p .. 'leased:' .. endpoint)
	local group = redis.call('HGET', p .. 'groups', endpoint)
	if group then
		redis.call('HDEL', p .. 'groups', endpoint)
		redis.call('SREM', p .. 'members:' .. group, endpoint)
	end
end
`;

/**
 * The delivery `id`'s key, when `lease` is the one it holds; `nil`
 * otherwise. A released lease is `''`, which no claim ever hands out.
 */
const LEASED = `
local function leased(p, id, lease)
	local key = p .. 'delivery:' .. id
	if lease == '' or redis.call('HGET', key, 'lease') ~= lease then return nil end
	return key
end
`;

/**
 * `ARGV`: prefix, eventId, type, occurredAt, userId, userType, provider
 * (`''` when the event has none), data (the JSON of a generic event's
 * `data`, `''` for a user event), dueAt, maxPending (`0` for no cap), then
 * each endpoint followed by its group (`''` for none). Answers
 * `[inserted, refused…]`: how many deliveries were new, then the endpoints
 * whose delivery was refused. A delivery already held — waiting, claimed or
 * waiting for a retry — is kept as it is, and never refused.
 *
 * **Refused** means the endpoint — with a group, every endpoint of the group
 * together — already holds `maxPending` deliveries: nothing is written for
 * it, and the other endpoints are inserted.
 *
 * **All or none**: Redis does not roll a script back when a command in it
 * fails — a key of the wrong type, a permission refused — so the inserts run
 * under `pcall`, each write recording how to undo it, and a failure undoes
 * every write before it, in reverse, before the script fails.
 */
export const INSERT_DELIVERIES = `
local p, eventId, eventType, dueAt = ARGV[1], ARGV[2], ARGV[3], ARGV[9]
local maxPending = tonumber(ARGV[10])
local undo = {}
local function write(rollback, ...)
	local reply = redis.call(...)
	undo[#undo + 1] = rollback
	return reply
end
-- What waits for the endpoint, or for every endpoint of its group: counted
-- once per call, then kept up as the call inserts.
local pending = {}
local function unitOf(endpoint, group)
	local unit = group == '' and ('e:' .. endpoint) or ('g:' .. group)
	if not pending[unit] then
		local count = redis.call('ZCARD', p .. 'due:' .. endpoint)
		if group ~= '' then
			for _, member in ipairs(redis.call('SMEMBERS', p .. 'members:' .. group)) do
				if member ~= endpoint then
					count = count + redis.call('ZCARD', p .. 'due:' .. member)
				end
			end
		end
		pending[unit] = count
	end
	return unit
end
-- The endpoint joins its group, leaving the one it was in.
local function join(endpoint, group)
	local groups = p .. 'groups'
	local old = redis.call('HGET', groups, endpoint)
	if old == group then return end
	if old then
		write({ 'SADD', p .. 'members:' .. old, endpoint }, 'SREM', p .. 'members:' .. old, endpoint)
		write({ 'HSET', groups, endpoint, old }, 'HSET', groups, endpoint, group)
	else
		write({ 'HDEL', groups, endpoint }, 'HSET', groups, endpoint, group)
	end
	write({ 'SREM', p .. 'members:' .. group, endpoint }, 'SADD', p .. 'members:' .. group, endpoint)
end
local reply = { 0 }
local ok, failure = pcall(function()
	local endpoints = p .. 'endpoints'
	for i = 11, #ARGV, 2 do
		local endpoint, group = ARGV[i], ARGV[i + 1]
		local id = eventId .. ':' .. eventType .. ':' .. endpoint
		local key = p .. 'delivery:' .. id
		local unit = maxPending > 0 and unitOf(endpoint, group)
		if redis.call('EXISTS', key) == 1 then
			-- held already: kept as it is
		elseif unit and pending[unit] >= maxPending then
			reply[#reply + 1] = endpoint
		else
			local due = p .. 'due:' .. endpoint
			write({ 'ZREM', due, id }, 'ZADD', due, dueAt, id)
			if redis.call('SISMEMBER', endpoints, endpoint) == 0 then
				write({ 'SREM', endpoints, endpoint }, 'SADD', endpoints, endpoint)
			end
			if group ~= '' then join(endpoint, group) end
			local fields = {
				'eventId', eventId, 'type', eventType, 'occurredAt', ARGV[4],
				'endpoint', endpoint, 'attempts', '0', 'lease', '' }
			if ARGV[8] ~= '' then
				fields[#fields + 1] = 'data'
				fields[#fields + 1] = ARGV[8]
			else
				fields[#fields + 1] = 'userId'
				fields[#fields + 1] = ARGV[5]
				fields[#fields + 1] = 'userType'
				fields[#fields + 1] = ARGV[6]
			end
			write({ 'DEL', key }, 'HSET', key, unpack(fields))
			if ARGV[7] ~= '' then redis.call('HSET', key, 'provider', ARGV[7]) end
			if unit then pending[unit] = pending[unit] + 1 end
			reply[1] = reply[1] + 1
		end
	end
end)
if ok then return reply end
for i = #undo, 1, -1 do redis.pcall(unpack(undo[i])) end
if type(failure) == 'table' and failure.err then
	return redis.error_reply(failure.err)
end
return redis.error_reply(tostring(failure))
`;

/** `ARGV`: prefix, id, lease, until. `1` when extended, `0` when not held. */
export const EXTEND_LEASE = `${LEASED}
local p, id = ARGV[1], ARGV[2]
local key = leased(p, id, ARGV[3])
if not key then return 0 end
local endpoint = redis.call('HGET', key, 'endpoint')
redis.call('ZADD', p .. 'due:' .. endpoint, ARGV[4], id)
-- XX: only a claim that counts requests in flight wrote it.
redis.call('ZADD', p .. 'leased:' .. endpoint, 'XX', ARGV[4], id)
return 1
`;

/**
 * `ARGV`: prefix, id, lease, dueAt, status, error — `''` for `null`. `1`
 * when scheduled and the lease released, `0` when not held.
 */
export const SCHEDULE_RETRY = `${LEASED}
local p, id = ARGV[1], ARGV[2]
local key = leased(p, id, ARGV[3])
if not key then return 0 end
-- The endpoint is read before the first write. A refusal of the ZADD after
-- the HSET leaves the lease released and the failure stored, with the
-- delivery due when the old lease ends: retried then, earlier than scheduled.
local endpoint = redis.call('HGET', key, 'endpoint')
redis.call('HSET', key, 'status', ARGV[5], 'error', ARGV[6], 'lease', '')
redis.call('ZADD', p .. 'due:' .. endpoint, ARGV[4], id)
redis.call('ZREM', p .. 'leased:' .. endpoint, id)
return 1
`;

/**
 * `ARGV`: prefix, id, lease. `1` when removed, `0` when not held or gone.
 * The endpoint leaves the set of endpoints, and its group, with its last
 * delivery.
 */
export const DELETE_DELIVERY = `${LEASED}${FORGET}
local p, id = ARGV[1], ARGV[2]
local key = leased(p, id, ARGV[3])
if not key then return 0 end
local endpoint = redis.call('HGET', key, 'endpoint')
local due = p .. 'due:' .. endpoint
-- The hash first: a member left without it is dropped by the next claim,
-- where a hash left without its member would wait for ever.
redis.call('DEL', key)
redis.call('ZREM', due, id)
redis.call('ZREM', p .. 'leased:' .. endpoint, id)
if redis.call('ZCARD', due) == 0 then forget(p, endpoint) end
return 1
`;
