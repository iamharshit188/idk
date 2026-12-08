# Licensing (paid exports)

Free exports of Kinetic video, Kinetic PNG and print files carry a small "Made with Grapotapy" mark. A licence code removes it.
Codes are `base64url(payload).base64url(signature)`, signed with Ed25519. The server verifies them at `/api/license`; the browser keeps a verified code in `localStorage` and re-checks it in the background, so a revoked code stops working.

## One-time setup

```
node scripts/license.mjs keygen
```

Prints `LICENSE_PUBLIC_KEY` and `LICENSE_PRIVATE_KEY`.

* Put `LICENSE_PUBLIC_KEY` in the Vercel project env (Production and Preview). Without it every code answers "not set up on this server" and exports stay marked.
* Keep `LICENSE_PRIVATE_KEY` offline (password manager). Never commit it, never set it on Vercel. Anyone holding it can mint codes.
* Optional `REVOKED_LICENSES`: comma separated order ids to switch off (refunds, chargebacks). Matching ignores case.
* A code's expiry day is inclusive. A saved code stays active when the server answers `unconfigured`, with an error page, or with anything that is not a clear verdict; only `signature`, `revoked` and `expired` switch it off.

## Selling a code

```
LICENSE_PRIVATE_KEY=... node scripts/license.mjs sign order-1042        # no expiry
LICENSE_PRIVATE_KEY=... node scripts/license.mjs sign order-1042 365    # expires in 365 days
```

Send the printed code to the buyer (Gumroad, Lemon Squeezy and Stripe payment links can all deliver text after payment; automate with their webhook later). The order id goes in the code, so a refund is one line in `REVOKED_LICENSES`.

## Honest limits

Rendering happens in the browser, so the mark can be removed by someone who edits the page. The licence sells convenience and a clean file to people who will pay; it is not copy protection. If that matters later, move final renders to a server.
