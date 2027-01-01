// Secrets: the switch for Flutter apps. MIT.
/// THE switch for every secret in the app.
///
/// Set `defaultValue` to false, or build with `--dart-define=SECRETS=false`.
/// It is a constant, so with it off the release build has no listener and no
/// overlay, and the compiler drops the code behind them.
const bool secretsOn = bool.fromEnvironment('SECRETS', defaultValue: true);
