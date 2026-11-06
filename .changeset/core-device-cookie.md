---
"@softistx/janus": minor
---

Export the device cookie: `deviceCookie(token, options?)` answers the `Set-Cookie` value, `deviceFromCookieHeader(header, options?)` reads the token from a `Cookie` header, with `DEVICE_COOKIE` and `DeviceCookieOptions`.

`deviceCookie` throws a `RangeError` for a `maxAge` that is not finite, is negative or is above 34560000 (400 days), and a `TypeError` for a name, prefix or attribute a browser would refuse (an invalid name, a `__Secure-` or `__Host-` cookie without its required attributes, or `;`, CR or LF in an attribute).
