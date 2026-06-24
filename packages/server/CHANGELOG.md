# Changelog

## 0.1.0

- Initial release. The server SDK:
  - `watchCommands(connection, opts, onCommand)` , websocket (onLogs) + backfill
    listener that decodes signed command transactions. Robust, dedupes, nothing
    is missed.
  - `serve(connection, opts)` , listener + interpreter in one call.
  - `createInterpreter(opts)` , routing, arg validation, role authorization
    (fails closed), idempotency, serial execution per app.
  - `extractCommand` and the re-exported envelope helpers from `wirebus`.
