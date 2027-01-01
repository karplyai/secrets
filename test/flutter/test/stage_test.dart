// Tests for the reusable part: the switch, the watcher and the stage.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import '../../../skills/secrets/assets/flutter/stage.dart';
import '../../../skills/secrets/assets/flutter/watcher.dart';

class _Dot extends Secret {
  _Dot({this.canPlay = true});
  final bool canPlay;
  final drawnAt = <Duration>[];
  int disposed = 0;
  bool? soundWasStill;

  static Duration ms(int n) => Duration(milliseconds: n);

  @override
  Duration get length => ms(1000);
  @override
  Duration get stillAt => ms(500);
  @override
  List<(Duration, Thump)> get thumps => [
    (ms(200), Thump.light),
    (ms(600), Thump.medium),
  ];
  @override
  bool read(BuildContext context, RenderBox stage) => canPlay;
  @override
  Future<Uint8List> sound({required bool still}) async {
    soundWasStill = still;
    return Uint8List(1);
  }

  @override
  void paint(Canvas canvas, Size size, Duration at) => drawnAt.add(at);
  @override
  void dispose() => disposed++;
}

void main() {
  final haptics = <String>[];
  late _Dot dot;
  late int stopped;

  setUp(() {
    haptics.clear();
    dot = _Dot();
    stopped = 0;
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
          if (call.method == 'HapticFeedback.vibrate') {
            haptics.add('${call.arguments}'.split('.').last);
          }
          return null;
        });
  });

  Future<void> open(
    WidgetTester tester, {
    bool calm = false,
    bool quiet = false,
    bool ambient = false,
    SecretVoice? voice,
  }) => tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: calm),
        child: child!,
      ),
      home: Scaffold(
        body: Column(
          children: [
            QuickTaps(
              times: 5,
              onFound: (context) => SecretStage.play(
                context,
                dot,
                quiet: quiet,
                obeysSilentSwitch: ambient,
                voice:
                    voice ??
                    (_) async =>
                        () => stopped++,
              ),
              child: const SizedBox(width: 80, height: 40, child: Text('26')),
            ),
            const Expanded(child: Text('the rest of the app')),
          ],
        ),
      ),
    ),
  );

  Future<void> tap(WidgetTester tester, int times, [int gapMs = 150]) async {
    for (var i = 0; i < times; i++) {
      final finger = await tester.startGesture(
        tester.getCenter(find.text('26')),
        // Pointer times are what the watcher reads.
        pointer: 100 + i,
      );
      await finger.up();
      await tester.pump(Duration(milliseconds: gapMs));
    }
  }

  // tester's pointers carry no time stamp, so give them one.
  Future<void> timedTaps(WidgetTester tester, List<(int, int)> downUp) async {
    final at = tester.getCenter(find.text('26'));
    for (final (down, up) in downUp) {
      final finger = TestPointer(down + 1);
      await tester.sendEventToBinding(
        finger.down(at, timeStamp: Duration(milliseconds: down)),
      );
      await tester.sendEventToBinding(
        finger.up(timeStamp: Duration(milliseconds: up)),
      );
    }
    await tester.pump();
  }

  Finder stage() => find.byWidgetPredicate(
    (w) => w is CustomPaint && '${w.painter.runtimeType}' == '_StagePainter',
  );

  testWidgets('four taps do nothing, the fifth starts it', (tester) async {
    await open(tester);
    await tap(tester, 4);
    expect(SecretStage.isPlaying, isFalse);
    await tap(tester, 1);
    expect(SecretStage.isPlaying, isTrue);
    expect(stage(), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
    expect(SecretStage.isPlaying, isFalse);
    expect(stage(), findsNothing);
    expect(dot.disposed, 1);
    expect(stopped, 1);
    expect(tester.binding.transientCallbackCount, 0);
  });

  testWidgets('slow taps, long presses and drags do not count', (tester) async {
    await open(tester);
    await timedTaps(tester, [
      for (var i = 1; i < 9; i++) (i * 900, i * 900 + 50),
    ]);
    expect(SecretStage.isPlaying, isFalse);
    await timedTaps(tester, [
      (20000, 20050), (20200, 20250), (20400, 21300), (21400, 21450), //
      (21600, 21650), (21800, 21850),
    ]);
    expect(SecretStage.isPlaying, isFalse);
    for (var i = 0; i < 6; i++) {
      await tester.drag(find.text('26'), const Offset(0, 60));
    }
    await tester.pump();
    expect(SecretStage.isPlaying, isFalse);
  });

  testWidgets('vibrates on the beat and never before', (tester) async {
    await open(tester);
    await tap(tester, 4);
    expect(haptics, isEmpty);
    await tap(tester, 1, 0);
    await tester.pump(); // the clock starts here
    await tester.pump(const Duration(milliseconds: 190));
    expect(haptics, isEmpty);
    await tester.pump(const Duration(milliseconds: 20));
    expect(haptics, ['lightImpact']);
    await tester.pump(const Duration(milliseconds: 380));
    expect(haptics, ['lightImpact']);
    await tester.pump(const Duration(milliseconds: 20));
    expect(haptics, ['lightImpact', 'mediumImpact']);
    await tester.pump(const Duration(seconds: 2));
    expect(haptics, hasLength(2));
  });

  testWidgets('skipped frames give one buzz, not a burst', (tester) async {
    await open(tester);
    await tap(tester, 5, 0);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 900));
    expect(haptics, ['mediumImpact']);
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets(
    'iPhone: silent unless the app obeys the silent switch, still buzzes',
    (tester) async {
      await open(tester);
      await tap(tester, 5);
      await tester.pump(const Duration(milliseconds: 300));
      expect(stage(), findsOneWidget);
      expect(dot.soundWasStill, isNull);
      expect(haptics, isNotEmpty);
      await tester.pump(const Duration(seconds: 2));

      dot = _Dot();
      await open(tester, ambient: true);
      await tap(tester, 5);
      expect(dot.soundWasStill, isFalse);
      await tester.pump(const Duration(seconds: 2));
    },
    variant: TargetPlatformVariant.only(TargetPlatform.iOS),
  );

  testWidgets('quiet: no sound, no vibration, still plays', (tester) async {
    await open(tester, quiet: true);
    await tap(tester, 5);
    expect(SecretStage.isPlaying, isTrue);
    await tester.pump(const Duration(milliseconds: 700));
    expect(dot.drawnAt.length, greaterThan(1));
    await tester.pump(const Duration(seconds: 1));
    expect(haptics, isEmpty);
    expect(dot.soundWasStill, isNull);
  });

  testWidgets('less motion: one still picture and one light tap', (
    tester,
  ) async {
    await open(tester, calm: true);
    await tap(tester, 5);
    for (var i = 0; i < 15; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(dot.drawnAt.toSet(), {dot.stillAt});
    expect(haptics, ['lightImpact']);
    expect(dot.soundWasStill, isTrue);
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
    expect(stage(), findsNothing);
  });

  testWidgets('if the sound fails the rest still plays', (tester) async {
    await open(tester, voice: (_) => throw StateError('no speaker'));
    await tap(tester, 5);
    expect(SecretStage.isPlaying, isTrue);
    await tester.pump(const Duration(seconds: 2));
    expect(tester.takeException(), isNull);
  });

  testWidgets('nothing to play with: nothing happens', (tester) async {
    dot = _Dot(canPlay: false);
    await open(tester);
    await tap(tester, 5);
    expect(SecretStage.isPlaying, isFalse);
    expect(stage(), findsNothing);
  });

  testWidgets('a touch elsewhere ends it, more taps on the spot do not', (
    tester,
  ) async {
    await open(tester);
    await tap(tester, 7, 20);
    expect(SecretStage.isPlaying, isTrue);
    await tester.tap(find.text('the rest of the app'));
    await tester.pump();
    expect(SecretStage.isPlaying, isFalse);
    expect(stage(), findsNothing);
    expect(stopped, 1);
  });

  testWidgets('never over a dialog, and a dialog ends it', (tester) async {
    await open(tester);
    await tap(tester, 5);
    final context = tester.element(find.text('26'));
    showDialog<void>(context: context, builder: (_) => const Text('Delete?'));
    await tester.pump();
    await tester.pump();
    expect(SecretStage.isPlaying, isFalse);
    expect(await SecretStage.play(context, _Dot()), isFalse);
  });

  testWidgets('going to the background ends it', (tester) async {
    await open(tester);
    await tap(tester, 5);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    expect(SecretStage.isPlaying, isFalse);
    expect(stopped, 1);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();
  });

  testWidgets('leaving the screen ends it', (tester) async {
    await open(tester);
    await tap(tester, 5);
    await tester.pumpWidget(const SizedBox());
    await tester.pump();
    expect(SecretStage.isPlaying, isFalse);
  });
}
