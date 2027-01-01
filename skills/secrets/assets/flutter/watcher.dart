// Secrets: the watcher for Flutter apps. MIT.
import 'package:flutter/widgets.dart';

/// Notices [times] quick taps on [child], then calls [onFound].
///
/// It only listens to raw pointers, so it never competes with the app's own
/// taps, scrolling or drag-to-reorder. It keeps no timer and stores nothing.
class QuickTaps extends StatefulWidget {
  const QuickTaps({
    super.key,
    required this.times,
    required this.onFound,
    required this.child,
    this.within = const Duration(milliseconds: 700),
  });

  final int times;

  /// The longest pause allowed between two taps.
  final Duration within;
  final void Function(BuildContext context) onFound;
  final Widget child;

  @override
  State<QuickTaps> createState() => _QuickTapsState();
}

class _QuickTapsState extends State<QuickTaps> {
  static const _slop = 18.0;

  int _count = 0;
  int? _pointer;
  Offset _downAt = Offset.zero;
  Duration _downTime = Duration.zero;
  Duration _lastTap = Duration.zero;

  void _down(PointerDownEvent event) {
    if (_pointer != null) _count = 0; // a second finger is not a tap
    _pointer = event.pointer;
    _downAt = event.position;
    _downTime = event.timeStamp;
  }

  void _up(PointerUpEvent event) {
    if (event.pointer != _pointer) return;
    _pointer = null;
    final isTap =
        (event.position - _downAt).distance < _slop &&
        event.timeStamp - _downTime < widget.within;
    if (!isTap) {
      _count = 0;
      return;
    }
    final isQuick = event.timeStamp - _lastTap < widget.within;
    _count = isQuick ? _count + 1 : 1;
    _lastTap = event.timeStamp;
    if (_count == widget.times) {
      _count = 0;
      widget.onFound(context);
    }
  }

  void _cancel(PointerCancelEvent event) {
    _pointer = null;
    _count = 0;
  }

  @override
  Widget build(BuildContext context) => Listener(
    behavior: HitTestBehavior.opaque,
    onPointerDown: _down,
    onPointerUp: _up,
    onPointerCancel: _cancel,
    child: widget.child,
  );
}
