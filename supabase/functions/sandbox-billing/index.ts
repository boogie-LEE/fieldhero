// Beta operator checkout and Paystack callbacks. No pilot sessions, live keys or customer data.
import {handler} from "./handler.ts";
Deno.serve(handler(name => Deno.env.get(name) || "", fetch));
