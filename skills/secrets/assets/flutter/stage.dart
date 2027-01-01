// Secrets: the stage for Flutter apps. MIT.
import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// How hard the phone taps back. Light and medium only, on purpose.
enum Thump { light, medium }

/// Starts a sound and hands back a way to stop it.
typedef SecretVoice = Future<VoidCallback> Function(Uint8List wav);

/// One secret. A fresh one is made each time it is found.
abstract class Secret {
  /// How long the whole thing takes.
  Duration get length;

  /// The moment to show, standing still, when the phone asks for less motion.
  Duration get stillAt;

  /// When the phone taps back, in order.
  List<(Duration, Thump)> get thumps;

  /// Look at the screen and remember what is needed. Look only, never change.
  /// Return false if there is nothing to play with.
  bool read(BuildContext context, RenderBox stage);

  /// Makes the sound as WAV bytes. Only called when sound is allowed.
  Future<Uint8List> sound({required bool still});

  /// Draws the moment [at]. The same [at] must always draw the same picture.
  void paint(Canvas canvas, Size size, Duration at);

  void dispose() {}
}

/// Plays a [Secret] on a layer above the app, then removes every trace.
///
/// - Touches go straight through to the app. A touch away from the spot that
///   started it also ends it.
/// - It ends by itself when the screen changes, something opens on top, the
///   list scrolls or the app goes to the background.
/// - [quiet] means no sound and no vibration.
/// - On an iPhone there is no sound unless [obeysSilentSwitch] is true. No app can
///   ask an iPhone whether its silent switch is on, so only set it when the app's
///   own audio session is `ambient` or `soloAmbient`, which iOS mutes by itself.
class SecretStage {
  SecretStage._(this._secret, this._spot, this._quiet, this._voice);

  static SecretStage? _current;
  static bool get isPlaying => _current != null;

  static const _fade = Duration(milliseconds: 250);
  static const _stillLength = Duration(milliseconds: 2600);

  final Secret _secret;
  final BuildContext _spot;
  final bool _quiet;
  final SecretVoice? _voice;

  final _clock = ValueNotifier<Duration>(Duration.zero);
  OverlayEntry? _entry;
  Ticker? _ticker;
  VoidCallback? _stopSound;
  AppLifecycleListener? _life;
  ModalRoute<Object?>? _route;
  late bool _still;
  late Offset _spotWas;
  int _nextThump = 0;

  /// Returns false if nothing was started.
  static Future<bool> play(
    BuildContext spot,
    Secret secret, {
    bool quiet = false,
    SecretVoice? voice,
    bool obeysSilentSwitch = false,
  }) async {
    if (isPlaying) return false;
    final route = ModalRoute.of(spot);
    if (route != null && !route.isCurrent) return false;
    final mayIgnoreSwitch =
        !kIsWeb &&
        defaultTargetPlatform == TargetPlatform.iOS &&
        !obeysSilentSwitch;
    final stage = _current = SecretStage._(
      secret,
      spot,
      quiet,
      mayIgnoreSwitch ? null : voice,
    );
    try {
      return await stage._start(route);
    } catch (_) {
      stage._end(); // a joke must never take the app down with it
      return false;
    }
  }

  Offset _whereIsSpot() =>
      (_spot.findRenderObject()! as RenderBox).localToGlobal(Offset.zero);

  Future<bool> _start(ModalRoute<Object?>? route) async {
    final overlay = Overlay.of(_spot, rootOverlay: true);
    _route = route;
    _still = MediaQuery.disableAnimationsOf(_spot);
    if (!_secret.read(
      _spot,
      overlay.context.findRenderObject()! as RenderBox,
    )) {
      _end();
      return false;
    }
    _spotWas = _whereIsSpot();

    if (!_quiet && _voice != null) {
      try {
        _stopSound = await _voice(await _secret.sound(still: _still));
      } catch (_) {
        // No sound today. The rest still works.
      }
      if (!_canGoOn()) {
        _end();
        return false;
      }
    }

    _life = AppLifecycleListener(onInactive: _end);
    _entry = OverlayEntry(
      builder: (_) => IgnorePointer(
        child: ExcludeSemantics(
          child: RepaintBoundary(
            child: CustomPaint(
              painter: _StagePainter(this, _clock),
              size: Size.infinite,
            ),
          ),
        ),
      ),
    );
    overlay.insert(_entry!);
    GestureBinding.instance.pointerRouter.addGlobalRoute(_onPointer);
    _ticker = Ticker(_tick)..start();
    return true;
  }

  bool _canGoOn() =>
      _spot.mounted &&
      (_route?.isCurrent ?? true) &&
      (_whereIsSpot() - _spotWas).distance < 1;

  void _tick(Duration at) {
    if (at >= (_still ? _stillLength : _secret.length) || !_canGoOn()) {
      _end();
      return;
    }
    _clock.value = at;
    if (_quiet) return;
    if (_still) {
      if (_nextThump == 0) _thump(Thump.light);
      _nextThump = 1;
      return;
    }
    // If a slow phone skips frames, tap once, not once per missed beat.
    final before = _nextThump;
    final thumps = _secret.thumps;
    while (_nextThump < thumps.length && thumps[_nextThump].$1 <= at) {
      _nextThump++;
    }
    if (_nextThump > before) _thump(thumps[_nextThump - 1].$2);
  }

  void _thump(Thump thump) => unawaited(switch (thump) {
    Thump.light => HapticFeedback.lightImpact(),
    Thump.medium => HapticFeedback.mediumImpact(),
  });

  void _onPointer(PointerEvent event) {
    if (event is PointerSignalEvent) return _end();
    if (event is! PointerDownEvent || !_spot.mounted) return;
    // People keep tapping the spot after it has started. Let them.
    final spot = _whereIsSpot() & (_spot.findRenderObject()! as RenderBox).size;
    if (!spot.inflate(12).contains(event.position)) _end();
  }

  void _end() {
    if (_current != this) return;
    _current = null;
    if (_entry != null) {
      GestureBinding.instance.pointerRouter.removeGlobalRoute(_onPointer);
    }
    _life?.dispose();
    _ticker?.dispose();
    _entry?.remove();
    _entry?.dispose();
    _stopSound?.call();
    _secret.dispose();
  }

  void _paint(Canvas canvas, Size size) {
    if (!_still) return _secret.paint(canvas, size, _clock.value);
    final t = _clock.value;
    final left = _stillLength - t;
    final near = t < left ? t : left;
    final opacity = (near.inMicroseconds / _fade.inMicroseconds).clamp(0, 1);
    canvas.saveLayer(
      Offset.zero & size,
      Paint()..color = Color.fromRGBO(0, 0, 0, opacity.toDouble()),
    );
    _secret.paint(canvas, size, _secret.stillAt);
    canvas.restore();
  }
}

class _StagePainter extends CustomPainter {
  _StagePainter(this._stage, Listenable clock) : super(repaint: clock);

  final SecretStage _stage;

  @override
  void paint(Canvas canvas, Size size) => _stage._paint(canvas, size);

  @override
  bool shouldRepaint(_StagePainter oldDelegate) => oldDelegate._stage != _stage;
}
