import 'package:flutter/material.dart';

void main() => runApp(const GajiQudwahApp());

class GajiQudwahApp extends StatelessWidget {
  const GajiQudwahApp({super.key});

  @override
  Widget build(BuildContext context) {
    const navy = Color(0xFF17324D);
    const teal = Color(0xFF168C82);
    return MaterialApp(
      title: 'Gaji Qudwah',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: teal, primary: navy),
        scaffoldBackgroundColor: const Color(0xFFF4F7FA),
        fontFamily: 'Arial',
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        ),
      ),
      home: const DashboardPage(),
    );
  }
}

class DashboardPage extends StatefulWidget {
  const DashboardPage({super.key});

  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  int selected = 0;
  final pages = const [
    'Dashboard', 'Data Pegawai', 'Komponen Gaji', 'Penggajian',
    'Slip Gaji', 'Laporan', 'Pengaturan'
  ];

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 900;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        surfaceTintColor: Colors.transparent,
        title: const Text('GAJI QU DWAh', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1.1)),
        actions: [
          const CircleAvatar(backgroundColor: Color(0xFFE5F3F1), child: Icon(Icons.person_outline, color: Color(0xFF168C82))),
          const SizedBox(width: 10),
          if (wide) const Padding(
            padding: EdgeInsets.only(right: 24),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start,
              children: [Text('Administrator', style: TextStyle(fontWeight: FontWeight.w700)), Text('SIT Qudwah', style: TextStyle(fontSize: 12, color: Colors.grey))]),
          ) else const SizedBox(width: 16),
        ],
      ),
      drawer: wide ? null : Drawer(child: _navigation()),
      body: Row(children: [
        if (wide) SizedBox(width: 245, child: _navigation()),
        Expanded(child: _content()),
      ]),
    );
  }

  Widget _navigation() => Container(
    color: const Color(0xFF17324D),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Padding(
        padding: EdgeInsets.fromLTRB(22, 24, 18, 20),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.account_balance_wallet_outlined, color: Colors.white, size: 34),
          SizedBox(height: 12),
          Text('PANEL ADMINISTRATOR', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, letterSpacing: 1)),
          SizedBox(height: 4),
          Text('Sistem Penggajian SIT Qudwah', style: TextStyle(color: Colors.white70, fontSize: 12)),
        ]),
      ),
      const Divider(color: Colors.white24, height: 1),
      for (var i = 0; i < pages.length; i++)
        ListTile(
          selected: selected == i,
          selectedTileColor: Colors.white.withValues(alpha: .13),
          leading: Icon(_icons[i], color: selected == i ? Colors.white : Colors.white70, size: 21),
          title: Text(pages[i], style: TextStyle(color: selected == i ? Colors.white : Colors.white70, fontWeight: selected == i ? FontWeight.w700 : FontWeight.normal)),
          onTap: () => setState(() => selected = i),
        ),
      const Spacer(),
      const Padding(
        padding: EdgeInsets.all(18),
        child: Text('Versi awal • SIT Qudwah', style: TextStyle(color: Colors.white54, fontSize: 11)),
      ),
    ]),
  );

  static const _icons = [
    Icons.dashboard_outlined, Icons.groups_outlined, Icons.tune,
    Icons.payments_outlined, Icons.receipt_long_outlined,
    Icons.bar_chart_outlined, Icons.settings_outlined
  ];

  Widget _content() {
    if (selected != 0) {
      return Padding(
        padding: const EdgeInsets.all(28),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(pages[selected], style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: Color(0xFF17324D))),
          const SizedBox(height: 12),
          const Text('Modul ini sedang disiapkan. Data belum dihubungkan ke database.', style: TextStyle(color: Colors.black54)),
          const SizedBox(height: 20),
          const Card(child: Padding(padding: EdgeInsets.all(20), child: Row(children: [
            Icon(Icons.construction_outlined, color: Color(0xFF168C82)),
            SizedBox(width: 12),
            Expanded(child: Text('Tahap pembangunan berikutnya akan mengaktifkan modul ini setelah sistem login dan hak akses selesai.')),
          ]))),
        ]),
      );
    }
    return SingleChildScrollView(
      padding: const EdgeInsets.all(24),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Dashboard', style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Color(0xFF17324D))),
        const SizedBox(height: 6),
        Text('Ringkasan administrasi penggajian • SIT Qudwah', style: TextStyle(color: Colors.blueGrey.shade600)),
        const SizedBox(height: 22),
        LayoutBuilder(builder: (context, box) {
          final count = box.maxWidth > 850 ? 4 : box.maxWidth > 520 ? 2 : 1;
          final cards = [
            _StatCard(title: 'Total Pegawai', value: '—', caption: 'Belum terhubung', icon: Icons.groups_outlined),
            _StatCard(title: 'Penggajian Bulan Ini', value: '—', caption: 'Belum ada transaksi', icon: Icons.payments_outlined),
            _StatCard(title: 'Total Gaji Bersih', value: '—', caption: 'Menunggu data', icon: Icons.account_balance_wallet_outlined),
            _StatCard(title: 'Slip Gaji', value: '—', caption: 'Belum diterbitkan', icon: Icons.receipt_long_outlined),
          ];
          return GridView.count(
            crossAxisCount: count,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisSpacing: 14,
            mainAxisSpacing: 14,
            childAspectRatio: count == 1 ? 3.0 : 1.65,
            children: cards,
          );
        }),
        const SizedBox(height: 22),
        Card(child: Padding(
          padding: const EdgeInsets.all(22),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Status Sistem', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 16),
            _status('Antarmuka aplikasi', 'Siap dikembangkan', Icons.check_circle_outline, const Color(0xFF168C82)),
            _status('Database Google Sheets', 'Belum dikonfigurasi', Icons.pending_outlined, Colors.orange),
            _status('Penyimpanan Google Drive', 'Belum dikonfigurasi', Icons.pending_outlined, Colors.orange),
            _status('Login dan pembatasan akses', 'Belum dibuat', Icons.lock_outline, Colors.blueGrey),
            const SizedBox(height: 12),
            const Text('Catatan: angka pada dashboard belum mengambil data nyata. Jangan gunakan untuk keputusan pembayaran sebelum backend dan pengujian selesai.',
              style: TextStyle(color: Colors.black54, fontSize: 12)),
          ]),
        )),
      ]),
    );
  }

  Widget _status(String label, String value, IconData icon, Color color) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: Row(children: [
      Icon(icon, color: color, size: 20),
      const SizedBox(width: 12),
      Expanded(child: Text(label)),
      Text(value, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12)),
    ]),
  );
}

class _StatCard extends StatelessWidget {
  final String title, value, caption;
  final IconData icon;
  const _StatCard({required this.title, required this.value, required this.caption, required this.icon});

  @override
  Widget build(BuildContext context) => Card(child: Padding(
    padding: const EdgeInsets.all(18),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
      Row(children: [
        Expanded(child: Text(title, style: const TextStyle(color: Colors.black54, fontSize: 13, fontWeight: FontWeight.w600))),
        Icon(icon, color: const Color(0xFF168C82)),
      ]),
      Text(value, style: const TextStyle(fontSize: 27, fontWeight: FontWeight.w800, color: Color(0xFF17324D))),
      Text(caption, style: const TextStyle(color: Colors.black45, fontSize: 11)),
    ]),
  ));
}
