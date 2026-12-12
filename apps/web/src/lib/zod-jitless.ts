import {z} from "zod";

/**
 * Zod compiles object parsers with `new Function`, which the page's CSP
 * (`script-src 'self'`, no `unsafe-eval`) blocks and reports as a
 * `securitypolicyviolation` once per page load, even though zod catches the
 * throw. The interpreted path parses the same data, so the JIT stays off.
 * Import this module first in a page entry: zod probes while a schema is built,
 * so the switch has to be set before any schema module runs.
 */
z.config({jitless: true});
