import 'package:flutter_test/flutter_test.dart';
import 'package:gaji_qudwah/main.dart';

void main() {
  testWidgets('Gaji Qudwah dashboard renders', (WidgetTester tester) async {
    await tester.pumpWidget(const GajiQudwahApp());

    expect(find.text('GAJI QUDWAH'), findsOneWidget);
    expect(find.text('Dashboard'), findsWidgets);
    expect(find.text('Status Sistem'), findsOneWidget);
  });
}
