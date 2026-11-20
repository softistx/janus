import { FORGET } from './scripts';

/**
 * The two claims' scripts: `scripts.ts` holds the layout of the keys, and
 * the scripts of the four other methods.
 */

/**
 * Claims up to `remaining` deliveries of one endpoint due at `now`, earliest
 * first, into `out`, and answers how many it may still claim. A member
 * whose hash is gone — a key deleted by hand — is dropped on the way, and
 * the walk goes on past it.
 *
 * `seen` holds the ids this call already claimed: a lease that ends at `now`
 * or earlier leaves a delivery in range, and the walk past a stale member
 * reads the range again — it must not answer that delivery twice.
 *
 * With a `cap` above 0 — `maxInFlight` — the endpoint's **unit** (its group,
 * or itself) is claimed from only up to `cap` deliveries under a lease that
 * has not ended at `now`. `flying` holds each unit's count for this call:
 * read once from the units' `leased:` sets, whose members a lease ended for
 * are dropped first, then kept up as the call claims.
 */
const CLAIM_FROM = `${FORGET}
-- The unit an endpoint is counted in, its count read on the first call.
local function unitOf(p, endpoint, now, flying)
	local group = redis.call('HGET', p .. 'groups', endpoint)
	local unit = group and ('g:' .. group) or ('e:' .. endpoint)
	if flying[unit] then return unit end
	local members = group and redis.call('SMEMBERS', p .. 'members:' .. group) or { endpoint }
	local count = 0
	for _, member in ipairs(members) do
		local leased = p .. 'leased:' .. member
		redis.call('ZREMRANGEBYSCORE', leased, '-inf', now)
		count = count + redis.call('ZCARD', leased)
	end
	flying[unit] = count
	return unit
end
local function claimFrom(p, endpoint, now, leaseUntil, lease, remaining, out, seen, cap, flying)
	local due = p .. 'due:' .. endpoint
	local left, unit = remaining, nil
	if cap > 0 then
		unit = unitOf(p, endpoint, now, flying)
		left = math.min(left, cap - flying[unit])
		if left <= 0 then return remaining end
	end
	local here = 0
	local stale
	repeat
		stale = false
		local ids = redis.call('ZRANGEBYSCORE', due, '-inf', now, 'LIMIT', 0, left + here)
		for _, id in ipairs(ids) do
			local key = p .. 'delivery:' .. id
			if seen[id] or left <= 0 then
				-- claimed by this call already, or the limit is reached
			elseif redis.call('EXISTS', key) == 0 then
				redis.call('ZREM', due, id)
				redis.call('ZREM', p .. 'leased:' .. endpoint, id)
				stale = true
			else
				seen[id] = true
				here = here + 1
				redis.call('HINCRBY', key, 'attempts', 1)
				redis.call('HSET', key, 'lease', lease)
				redis.call('ZADD', due, leaseUntil, id)
				if unit then redis.call('ZADD', p .. 'leased:' .. endpoint, leaseUntil, id) end
				local fields = redis.call('HGETALL', key)
				table.insert(fields, 1, id)
				out[#out + 1] = fields
				left = left - 1
			end
		end
	until left <= 0 or not stale
	if unit then flying[unit] = flying[unit] + here end
	if redis.call('ZCARD', due) == 0 then forget(p, endpoint) end
	return remaining - here
end
`;

/**
 * `ARGV`: prefix, now, leaseUntil, limit, lease, maxInFlight (`0` for no
 * cap), then the endpoints in the order to walk them. Answers
 * `[[id, field, value, …], …]`.
 */
export const CLAIM_DELIVERIES = `${CLAIM_FROM}
local p, now, leaseUntil, lease = ARGV[1], ARGV[2], ARGV[3], ARGV[5]
local remaining, cap = tonumber(ARGV[4]), tonumber(ARGV[6])
local out, seen, walked, flying = {}, {}, {}, {}
for i = 7, #ARGV do
	if remaining <= 0 then break end
	local endpoint = ARGV[i]
	-- An endpoint named twice is walked once, as the memory queue does.
	if not walked[endpoint] then
		walked[endpoint] = true
		remaining = claimFrom(p, endpoint, now, leaseUntil, lease, remaining, out, seen, cap, flying)
	end
end
return out
`;

/**
 * `ARGV`: prefix, dueBefore, leaseUntil, limit, lease, maxInFlight (`0` for
 * no cap), then the endpoints known. The same claim, over every endpoint
 * with deliveries that is not known, in the order of their ids — **from a
 * rotating start**: after the endpoint the last orphan claim took its first
 * delivery from, kept in `{p}cursor`, so the endpoint whose id sorts first
 * does not take every claim while it has a backlog.
 */
export const CLAIM_ORPHANED_DELIVERIES = `${CLAIM_FROM}
local p, dueBefore, leaseUntil, lease = ARGV[1], ARGV[2], ARGV[3], ARGV[5]
local remaining, cap = tonumber(ARGV[4]), tonumber(ARGV[6])
local known = {}
for i = 7, #ARGV do known[ARGV[i]] = true end
local orphaned = {}
for _, endpoint in ipairs(redis.call('SMEMBERS', p .. 'endpoints')) do
	if not known[endpoint] then orphaned[#orphaned + 1] = endpoint end
end
table.sort(orphaned)
local first = 1
-- Nothing orphaned, nothing to rotate: no GET, no SET.
local cursor = #orphaned > 0 and redis.call('GET', p .. 'cursor') or false
if cursor then
	for i, endpoint in ipairs(orphaned) do
		if endpoint > cursor then
			first = i
			break
		end
	end
end
local out, seen, flying = {}, {}, {}
local began
for n = 0, #orphaned - 1 do
	if remaining <= 0 then break end
	local endpoint = orphaned[(first - 1 + n) % #orphaned + 1]
	local before = #out
	remaining = claimFrom(p, endpoint, dueBefore, leaseUntil, lease, remaining, out, seen, cap, flying)
	if not began and #out > before then began = endpoint end
end
if began then redis.call('SET', p .. 'cursor', began) end
return out
`;
