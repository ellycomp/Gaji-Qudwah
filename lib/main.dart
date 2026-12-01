import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const GajiQudwahApp());
}

const navy = Color(0xFF17324D);
const teal = Color(0xFF168C82);
const apiBaseUrl = 'https://asia-southeast2-aplikasi-gaji-556f3.cloudfunctions.net/api';

class GajiQudwahApp extends StatelessWidget {
  const GajiQudwahApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Gaji Qudwah',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: teal, primary: navy),
      scaffoldBackgroundColor: const Color(0xFFF4F7FA),
      cardTheme: CardThemeData(color: Colors.white, elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    ),
    home: const AuthGate(),
  );
}

class AuthGate extends StatelessWidget {
  const AuthGate({super.key});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasData) return const AccountAccessGate();
        return const LoginPage();
      },
    );
  }
}

class AccountAccessGate extends StatelessWidget {
  const AccountAccessGate({super.key});

  Future<Map<String,dynamic>> status(User user) async {
    final token=await user.getIdToken();
    final response=await http.get(Uri.parse('$apiBaseUrl/registration-status'),
      headers:{'Authorization':'Bearer $token'});
    if(response.statusCode!=200) throw Exception('Status akun belum dapat diperiksa.');
    return jsonDecode(response.body) as Map<String,dynamic>;
  }

  @override
  Widget build(BuildContext context)=>FutureBuilder<Map<String,dynamic>>(
    future:status(FirebaseAuth.instance.currentUser!),
    builder:(context,snapshot){
      if(snapshot.connectionState==ConnectionState.waiting) {
        return const Scaffold(body:Center(child:CircularProgressIndicator()));
      }
      if(snapshot.hasError) return Scaffold(body:Center(child:Padding(
        padding:const EdgeInsets.all(24),child:Column(mainAxisSize:MainAxisSize.min,children:[
          const Text('Belum dapat memeriksa status akun.'),
          const SizedBox(height:8),Text(snapshot.error.toString(),textAlign:TextAlign.center),
          const SizedBox(height:16),FilledButton(onPressed:()=>FirebaseAuth.instance.signOut(),child:const Text('Keluar')),
        ]))));
      final state=snapshot.data?['status'];
      if(state=='DISETUJUI') return const DashboardPage();
      return PendingApprovalPage(status:state?.toString()??'BELUM_MENDAFTAR');
    },
  );
}

class PendingApprovalPage extends StatelessWidget {
  const PendingApprovalPage({super.key,required this.status});
  final String status;
  @override
  Widget build(BuildContext context)=>Scaffold(body:Center(child:Card(
    margin:const EdgeInsets.all(24),child:Padding(padding:const EdgeInsets.all(28),child:Column(
      mainAxisSize:MainAxisSize.min,children:[
        const Icon(Icons.hourglass_top_rounded,size:52,color:teal),
        const SizedBox(height:16),
        const Text('AKUN MENUNGGU PERSETUJUAN',textAlign:TextAlign.center,
          style:TextStyle(fontSize:20,fontWeight:FontWeight.bold,color:navy)),
        const SizedBox(height:10),
        Text(status=='DITOLAK'?'Pendaftaran ditolak. Silakan hubungi Direktur.':
          'Akun belum disetujui Direktur. Silakan coba masuk kembali setelah mendapat persetujuan.',
          textAlign:TextAlign.center),
        const SizedBox(height:20),
        FilledButton(onPressed:()=>FirebaseAuth.instance.signOut(),child:const Text('Keluar')),
      ],
    )),
  )));
}

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController();
  final password = TextEditingController();
  bool loading = false;
  bool obscure = true;
  String? error;

  Future<void> signIn() async {
    if (email.text.trim().isEmpty || password.text.isEmpty) {
      setState(() => error = 'Email dan password wajib diisi.');
      return;
    }
    setState(() { loading = true; error = null; });
    try {
      await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: email.text.trim(),
        password: password.text,
      );
    } on FirebaseAuthException catch (e) {
      setState(() => error = switch (e.code) {
        'invalid-credential' || 'wrong-password' || 'user-not-found' =>
          'Email atau password tidak sesuai.',
        'too-many-requests' => 'Terlalu banyak percobaan. Coba lagi nanti.',
        'network-request-failed' => 'Koneksi internet bermasalah.',
        _ => e.message ?? 'Login gagal. Periksa kembali data akun.',
      });
    } catch (_) {
      setState(() => error = 'Login belum berhasil. Coba lagi.');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.account_balance_wallet_outlined, size: 54, color: teal),
                  const SizedBox(height: 16),
                  const Text('GAJI QUDWAH', textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: navy)),
                  const SizedBox(height: 6),
                  const Text('Masuk menggunakan akun yang telah didaftarkan',
                    textAlign: TextAlign.center),
                  const SizedBox(height: 24),
                  TextField(controller: email, keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.username],
                    decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.email_outlined))),
                  const SizedBox(height: 12),
                  TextField(controller: password, obscureText: obscure,
                    autofillHints: const [AutofillHints.password],
                    onSubmitted: (_) => loading ? null : signIn(),
                    decoration: InputDecoration(labelText: 'Password',
                      prefixIcon: const Icon(Icons.lock_outline),
                      suffixIcon: IconButton(
                        onPressed: () => setState(() => obscure = !obscure),
                        icon: Icon(obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined))),
                  ),
                  if (error != null) ...[
                    const SizedBox(height: 12),
                    Text(error!, style: const TextStyle(color: Colors.red)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: loading ? null : signIn,
                    child: loading
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Masuk'),
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'firebase_options.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const GajiQudwahApp());
}

const navy = Color(0xFF17324D);
const teal = Color(0xFF168C82);
const apiBaseUrl = 'https://asia-southeast2-aplikasi-gaji-556f3.cloudfunctions.net/api';

class GajiQudwahApp extends StatelessWidget {
  const GajiQudwahApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Gaji Qudwah',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: teal, primary: navy),
      scaffoldBackgroundColor: const Color(0xFFF4F7FA),
      cardTheme: CardThemeData(color: Colors.white, elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
    ),
    home: const AuthGate(),
  );
}

class AuthGate extends StatelessWidget {
  const AuthGate({super.key});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasData) return const DashboardPage();
        return const LoginPage();
      },
    );
  }
}

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController();
  final password = TextEditingController();
  bool loading = false;
  bool obscure = true;
  String? error;

  Future<void> signIn() async {
    if (email.text.trim().isEmpty || password.text.isEmpty) {
      setState(() => error = 'Email dan password wajib diisi.');
      return;
    }
    setState(() { loading = true; error = null; });
    try {
      await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: email.text.trim(),
        password: password.text,
      );
    } on FirebaseAuthException catch (e) {
      setState(() => error = switch (e.code) {
        'invalid-credential' || 'wrong-password' || 'user-not-found' =>
          'Email atau password tidak sesuai.',
        'too-many-requests' => 'Terlalu banyak percobaan. Coba lagi nanti.',
        'network-request-failed' => 'Koneksi internet bermasalah.',
        _ => e.message ?? 'Login gagal. Periksa kembali data akun.',
      });
    } catch (_) {
      setState(() => error = 'Login belum berhasil. Coba lagi.');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.account_balance_wallet_outlined, size: 54, color: teal),
                  const SizedBox(height: 16),
                  const Text('GAJI QUDWAH', textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: navy)),
                  const SizedBox(height: 6),
                  const Text('Masuk menggunakan akun yang telah didaftarkan',
                    textAlign: TextAlign.center),
                  const SizedBox(height: 24),
                  TextField(controller: email, keyboardType: TextInputType.emailAddress,
                    autofillHints: const [AutofillHints.username],
                    decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.email_outlined))),
                  const SizedBox(height: 12),
                  TextField(controller: password, obscureText: obscure,
                    autofillHints: const [AutofillHints.password],
                    onSubmitted: (_) => loading ? null : signIn(),
                    decoration: InputDecoration(labelText: 'Password',
                      prefixIcon: const Icon(Icons.lock_outline),
                      suffixIcon: IconButton(
                        onPressed: () => setState(() => obscure = !obscure),
                        icon: Icon(obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined))),
                  ),
                  if (error != null) ...[
                    const SizedBox(height: 12),
                    Text(error!, style: const TextStyle(color: Colors.red)),
                  ],
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: loading ? null : signIn,
                    child: loading
                      ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Masuk'),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: loading ? null : () => Navigator.push(context,
                      MaterialPageRoute(builder: (_) => const RegisterPage())),
                    child: const Text('Daftar Akun Bendahara / Pegawai'),
                  ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class RegisterPage extends StatefulWidget {
  const RegisterPage({super.key});
  @override
  State<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends State<RegisterPage> {
  final name = TextEditingController();
  final email = TextEditingController();
  final password = TextEditingController();
  String role = 'KARYAWAN';
  bool loading = false;
  String? error;

  Future<void> register() async {
    if (name.text.trim().isEmpty || email.text.trim().isEmpty || password.text.length < 6) {
      setState(() => error = 'Lengkapi nama, email, dan password minimal 6 karakter.');
      return;
    }
    setState(() { loading = true; error = null; });
    UserCredential? credential;
    try {
      credential = await FirebaseAuth.instance.createUserWithEmailAndPassword(
        email: email.text.trim(), password: password.text);
      final token = await credential.user!.getIdToken();
      final response = await http.post(Uri.parse('$apiBaseUrl/register'),
        headers: {'Content-Type':'application/json','Authorization':'Bearer $token'},
        body: jsonEncode({'name':name.text.trim(),'requestedRole':role}));
      final data = jsonDecode(response.body) as Map<String,dynamic>;
      if (response.statusCode != 201 || data['ok'] != true) {
        throw Exception(data['message'] ?? 'Pendaftaran belum dapat disimpan.');
      }
      await FirebaseAuth.instance.signOut();
      if (!mounted) return;
      await showDialog<void>(context:context,builder:(context)=>AlertDialog(
        title:const Text('Pendaftaran diterima'),
        content:const Text('Akun berhasil dibuat dan menunggu persetujuan Direktur. Silakan masuk kembali setelah akun disetujui.'),
        actions:[FilledButton(onPressed:()=>Navigator.pop(context),child:const Text('Mengerti'))]));
      if (mounted) Navigator.pop(context);
    } on FirebaseAuthException catch(e) {
      setState(() => error = e.message ?? 'Pembuatan akun gagal.');
    } catch(e) {
      if (credential?.user != null) await FirebaseAuth.instance.signOut();
      setState(() => error = 'Akun mungkin sudah dibuat, tetapi pengajuan belum tersimpan ke database. Hubungi Direktur sebelum mencoba mendaftar ulang. Detail: $e');
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  void dispose(){name.dispose();email.dispose();password.dispose();super.dispose();}

  @override
  Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('Pendaftaran Akun')),
    body:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(24),child:ConstrainedBox(
      constraints:const BoxConstraints(maxWidth:440),child:Card(child:Padding(padding:const EdgeInsets.all(24),child:Column(
        crossAxisAlignment:CrossAxisAlignment.stretch,children:[
          const Text('DAFTAR AKUN GAJI QUDWAH',textAlign:TextAlign.center,style:TextStyle(fontSize:20,fontWeight:FontWeight.bold,color:navy)),
          const SizedBox(height:18),
          TextField(controller:name,decoration:const InputDecoration(labelText:'Nama lengkap')),
          const SizedBox(height:12),
          TextField(controller:email,keyboardType:TextInputType.emailAddress,decoration:const InputDecoration(labelText:'Email')),
          const SizedBox(height:12),
          TextField(controller:password,obscureText:true,decoration:const InputDecoration(labelText:'Password (minimal 6 karakter)')),
          const SizedBox(height:12),
          DropdownButtonFormField<String>(value:role,decoration:const InputDecoration(labelText:'Daftar sebagai'),
            items:const [DropdownMenuItem(value:'KARYAWAN',child:Text('Pegawai')),DropdownMenuItem(value:'BENDAHARA',child:Text('Bendahara'))],
            onChanged:loading?null:(v)=>setState(()=>role=v??'KARYAWAN')),
          const SizedBox(height:12),
          const Text('Akun hanya dapat digunakan setelah disetujui Direktur.',style:TextStyle(color:Colors.black54)),
          if(error!=null) Padding(padding:const EdgeInsets.only(top:12),child:Text(error!,style:const TextStyle(color:Colors.red))),
          const SizedBox(height:18),
          FilledButton(onPressed:loading?null:register,child:loading?const CircularProgressIndicator():const Text('Kirim Pendaftaran')),
        ])))))),
  );
}

class _Employee {
  _Employee(this.name, this.position, this.email);
  final String name, position, email;
}
class _Component {
  _Component(this.name, this.type, this.note);
  final String name, type, note;
}

class RegistrationApprovalPage extends StatefulWidget {
  const RegistrationApprovalPage({super.key});
  @override
  State<RegistrationApprovalPage> createState()=>_RegistrationApprovalPageState();
}

class _RegistrationApprovalPageState extends State<RegistrationApprovalPage> {
  bool loading=true;
  String? error;
  List<Map<String,dynamic>> registrations=[];

  Future<String> token() async => (await FirebaseAuth.instance.currentUser!.getIdToken())!;
  Future<void> load() async {
    setState(()=>{loading=true,error=null});
    try {
      final response=await http.get(Uri.parse('$apiBaseUrl/admin/registrations'),
        headers:{'Authorization':'Bearer ${await token()}'});
      final data=jsonDecode(response.body) as Map<String,dynamic>;
      if(response.statusCode!=200) throw Exception(data['message']??'Gagal mengambil pendaftaran.');
      registrations=List<Map<String,dynamic>>.from(data['registrations']??[]);
    } catch(e){error=e.toString();}
    finally{if(mounted)setState(()=>loading=false);}
  }
  Future<void> decide(Map<String,dynamic> item,String decision) async {
    try {
      final response=await http.patch(Uri.parse('$apiBaseUrl/admin/registrations'),
        headers:{'Content-Type':'application/json','Authorization':'Bearer ${await token()}'},
        body:jsonEncode({'uid':item['uid'],'decision':decision}));
      final data=jsonDecode(response.body) as Map<String,dynamic>;
      if(response.statusCode!=200) throw Exception(data['message']??'Keputusan gagal disimpan.');
      await load();
      if(mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content:Text(decision=='DISETUJUI'?'Pendaftaran disetujui.':'Pendaftaran ditolak.')));
    } catch(e){if(mounted)ScaffoldMessenger.of(context).showSnackBar(SnackBar(content:Text(e.toString())));}
  }
  @override
  void initState(){super.initState();load();}
  @override
  Widget build(BuildContext context)=>Padding(padding:const EdgeInsets.all(20),child:Column(
    crossAxisAlignment:CrossAxisAlignment.stretch,children:[
      Row(children:[const Expanded(child:Text('Persetujuan Pendaftaran',style:TextStyle(fontSize:24,fontWeight:FontWeight.bold,color:navy))),IconButton(onPressed:load,icon:const Icon(Icons.refresh))]),
      const Text('Hanya Direktur yang dapat menyetujui atau menolak akun baru.'),
      const SizedBox(height:12),
      if(loading) const Expanded(child:Center(child:CircularProgressIndicator()))
      else if(error!=null) Expanded(child:Center(child:Text(error!,textAlign:TextAlign.center)))
      else if(registrations.isEmpty) const Expanded(child:Center(child:Text('Tidak ada pendaftaran yang menunggu.')))
      else Expanded(child:ListView(children:registrations.map((item)=>Card(child:Padding(
        padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
          Text(item['name']??'',style:const TextStyle(fontWeight:FontWeight.bold,fontSize:17)),
          Text(item['email']??''),
          Text('Mengajukan: ${item['requestedRole']=='BENDAHARA'?'Bendahara':'Pegawai'}'),
          const SizedBox(height:10),
          Wrap(spacing:8,children:[
            FilledButton(onPressed:()=>decide(item,'DISETUJUI'),child:const Text('Setujui')),
            OutlinedButton(onPressed:()=>decide(item,'DITOLAK'),child:const Text('Tolak')),
          ])
        ]))))).toList()))
    ]));
}

class DashboardPage extends StatefulWidget {
  const DashboardPage({super.key});
  @override
  State<DashboardPage> createState() => _DashboardPageState();
}

class _DashboardPageState extends State<DashboardPage> {
  int selected = 0;
  final employees = <_Employee>[];
  final components = <_Component>[];
  final pages = const ['Dashboard','Persetujuan Pendaftaran','Data Pegawai','Komponen Gaji','Penggajian','Slip Gaji','Laporan','Pengaturan'];
  final icons = const [Icons.dashboard_outlined,Icons.how_to_reg_outlined,Icons.groups_outlined,Icons.tune,Icons.payments_outlined,Icons.receipt_long_outlined,Icons.bar_chart_outlined,Icons.settings_outlined];

  void toast(String s) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s)));

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 900;
    return Scaffold(
      appBar: AppBar(backgroundColor: Colors.white, surfaceTintColor: Colors.transparent,
        title: const Text('GAJI QUDWAH', style: TextStyle(fontWeight: FontWeight.w800, letterSpacing: 1)),
        actions: [IconButton(tooltip:'Keluar',onPressed:() async { await FirebaseAuth.instance.signOut(); },icon:const Icon(Icons.logout)),const SizedBox(width:8)]),
      drawer: wide ? null : Drawer(child: navigation()),
      body: Row(children:[if(wide) SizedBox(width:245,child:navigation()),Expanded(child: pageContent())]),
    );
  }

  Widget navigation() => Container(color:navy,child:Column(crossAxisAlignment:CrossAxisAlignment.stretch,children:[
    const Padding(padding:EdgeInsets.all(22),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Icon(Icons.account_balance_wallet_outlined,color:Colors.white,size:34),SizedBox(height:12),
      Text('PANEL ADMINISTRATOR',style:TextStyle(color:Colors.white,fontWeight:FontWeight.bold)),
      Text('Sistem Penggajian SIT Qudwah',style:TextStyle(color:Colors.white70,fontSize:12)),
    ])),
    const Divider(color:Colors.white24),
    for(var i=0;i<pages.length;i++) ListTile(
      selected:selected==i,selectedTileColor:Colors.white.withValues(alpha:.13),
      leading:Icon(icons[i],color:selected==i?Colors.white:Colors.white70),
      title:Text(pages[i],style:TextStyle(color:selected==i?Colors.white:Colors.white70)),
      onTap:(){setState(()=>selected=i);if(MediaQuery.sizeOf(context).width<900)Navigator.pop(context);},
    ),
    const Spacer(),
    const Padding(padding:EdgeInsets.all(18),child:Text('SIT Qudwah • Versi pengembangan',style:TextStyle(color:Colors.white54,fontSize:11))),
  ]));

  Widget shell(String title,String subtitle,List<Widget> children,{Widget? action}) => SingleChildScrollView(
    padding:const EdgeInsets.all(24),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      Row(children:[Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
        Text(title,style:const TextStyle(fontSize:27,fontWeight:FontWeight.w800,color:navy)),
        const SizedBox(height:5),Text(subtitle,style:TextStyle(color:Colors.blueGrey.shade600)),
      ])),if(action!=null)action]),
      const SizedBox(height:20),...children,
    ]),
  );

  Widget notice(String text) => Card(child:Padding(padding:const EdgeInsets.all(16),child:Row(crossAxisAlignment:CrossAxisAlignment.start,children:[
    const Icon(Icons.info_outline,color:teal),const SizedBox(width:12),Expanded(child:Text(text,style:const TextStyle(height:1.4))),
  ])));

  Widget empty(String title,String desc)=>Card(child:Padding(padding:const EdgeInsets.all(28),child:Center(child:Column(children:[
    const Icon(Icons.inbox_outlined,size:38,color:Colors.blueGrey),const SizedBox(height:10),
    Text(title,style:const TextStyle(fontWeight:FontWeight.bold,fontSize:16)),const SizedBox(height:5),
    Text(desc,textAlign:TextAlign.center,style:const TextStyle(color:Colors.black54)),
  ]))));

  Widget pageContent(){
    switch(selected){
      case 1:return const RegistrationApprovalPage();
      case 2:return employeePage();
      case 3:return componentPage();
      case 4:return payrollPage();
      case 5:return slipsPage();
      case 6:return reportsPage();
      case 7:return settingsPage();
      default:return dashboardPage();
    }
  }

  Widget dashboardPage()=>shell('Dashboard','Ringkasan administrasi penggajian • SIT Qudwah',[
    LayoutBuilder(builder:(context,box){
      final n=box.maxWidth>850?4:box.maxWidth>520?2:1;
      final data=[['Total Pegawai',employees.length.toString(),'Data sesi ini',Icons.groups_outlined],['Komponen Gaji',components.length.toString(),'Data sesi ini',Icons.tune],['Penggajian Bulan Ini','—','Belum diproses',Icons.payments_outlined],['Slip Gaji','—','Belum diterbitkan',Icons.receipt_long_outlined]];
      return GridView.count(crossAxisCount:n,shrinkWrap:true,physics:const NeverScrollableScrollPhysics(),crossAxisSpacing:12,mainAxisSpacing:12,childAspectRatio:n==1?3.2:1.6,children:data.map((d)=>Card(child:Padding(padding:const EdgeInsets.all(16),child:Column(crossAxisAlignment:CrossAxisAlignment.start,mainAxisAlignment:MainAxisAlignment.spaceBetween,children:[
        Row(children:[Expanded(child:Text(d[0] as String,style:const TextStyle(color:Colors.black54))),Icon(d[3] as IconData,color:teal)]),
        Text(d[1] as String,style:const TextStyle(fontSize:27,fontWeight:FontWeight.bold,color:navy)),
        Text(d[2] as String,style:const TextStyle(color:Colors.black45,fontSize:11)),
      ])))).toList());
    }),
    const SizedBox(height:16),
    notice('Menu-menu sudah aktif sebagai antarmuka. Data contoh hanya tersimpan sementara selama aplikasi terbuka. Jangan masukkan data pegawai atau gaji sebenarnya sebelum Firebase dan Google Sheets tersambung.'),
    Card(child:Column(children:[for(var i=1;i<pages.length;i++)ListTile(leading:Icon(icons[i],color:teal),title:Text(pages[i]),trailing:const Icon(Icons.chevron_right),onTap:()=>setState(()=>selected=i))])),
  ]);

  Widget employeePage()=>shell('Data Pegawai','Kelola daftar guru dan karyawan SIT Qudwah.',
    [notice('Formulir aktif untuk uji antarmuka. Data belum disimpan ke Google Sheets.'),
    if(employees.isEmpty)empty('Belum ada pegawai','Tekan Tambah Pegawai untuk mencoba formulir.')
    else ...employees.map((e)=>Card(child:ListTile(leading:const CircleAvatar(child:Icon(Icons.person)),title:Text(e.name),subtitle:Text(e.position+' • '+e.email),trailing:IconButton(icon:const Icon(Icons.delete_outline),onPressed:()=>setState(()=>employees.remove(e))))))],
    action:FilledButton.icon(onPressed:addEmployee,icon:const Icon(Icons.add),label:const Text('Tambah Pegawai')));

  Future<void> addEmployee()async{
    final n=TextEditingController(),p=TextEditingController(),m=TextEditingController();
    final ok=await showDialog<bool>(context:context,builder:(c)=>AlertDialog(title:const Text('Tambah Pegawai'),content:SizedBox(width:420,child:Column(mainAxisSize:MainAxisSize.min,children:[
      TextField(controller:n,decoration:const InputDecoration(labelText:'Nama lengkap')),
      TextField(controller:p,decoration:const InputDecoration(labelText:'Jabatan')),
      TextField(controller:m,decoration:const InputDecoration(labelText:'Email')),
    ])),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Batal')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Simpan'))]));
    if(ok==true){if(n.text.trim().isEmpty||p.text.trim().isEmpty){toast('Nama dan jabatan wajib diisi.');}else{setState(()=>employees.add(_Employee(n.text.trim(),p.text.trim(),m.text.trim())));toast('Ditambahkan sementara di sesi ini, belum tersimpan ke database.');}}
    n.dispose();p.dispose();m.dispose();
  }

  Widget componentPage()=>shell('Komponen Gaji','Siapkan jenis tunjangan dan potongan.',
    [notice('Jenis komponen bisa dicoba. Formula dan nominal belum diaktifkan karena aturan penggajian belum ditetapkan.'),
    if(components.isEmpty)empty('Belum ada komponen','Tekan Tambah Komponen untuk mencoba.')
    else ...components.map((c)=>Card(child:ListTile(leading:const Icon(Icons.tune,color:teal),title:Text(c.name),subtitle:Text(c.type+' • '+c.note),trailing:IconButton(icon:const Icon(Icons.delete_outline),onPressed:()=>setState(()=>components.remove(c))))))],
    action:FilledButton.icon(onPressed:addComponent,icon:const Icon(Icons.add),label:const Text('Tambah Komponen')));

  Future<void> addComponent()async{
    final n=TextEditingController(),note=TextEditingController();String type='Tunjangan';
    final ok=await showDialog<bool>(context:context,builder:(c)=>StatefulBuilder(builder:(c,refresh)=>AlertDialog(title:const Text('Tambah Komponen Gaji'),content:SizedBox(width:420,child:Column(mainAxisSize:MainAxisSize.min,children:[
      TextField(controller:n,decoration:const InputDecoration(labelText:'Nama komponen')),
      DropdownButtonFormField<String>(value:type,decoration:const InputDecoration(labelText:'Jenis'),items:const [DropdownMenuItem(value:'Tunjangan',child:Text('Tunjangan')),DropdownMenuItem(value:'Potongan',child:Text('Potongan'))],onChanged:(v)=>refresh(()=>type=v??'Tunjangan')),
      TextField(controller:note,decoration:const InputDecoration(labelText:'Catatan')),
    ])),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Batal')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Simpan'))])));
    if(ok==true){if(n.text.trim().isEmpty){toast('Nama komponen wajib diisi.');}else{setState(()=>components.add(_Component(n.text.trim(),type,note.text.trim())));toast('Komponen ditambahkan sementara di sesi ini.');}}
    n.dispose();note.dispose();
  }

  Widget payrollPage()=>shell('Penggajian','Persiapan proses penggajian bulanan.',[
    notice('Alur penggajian sudah ditampilkan, tetapi proses hitung dan penerbitan belum diaktifkan. Formula gaji, periode, absensi, tunjangan, dan potongan harus disepakati lebih dahulu.'),
    Card(child:Padding(padding:const EdgeInsets.all(20),child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      const Text('Tahapan penggajian',style:TextStyle(fontSize:18,fontWeight:FontWeight.bold)),
      for(final item in ['1. Pilih periode penggajian','2. Periksa data pegawai dan komponen','3. Hitung gaji dan lakukan pemeriksaan','4. Setujui dan terbitkan slip'])ListTile(contentPadding:EdgeInsets.zero,leading:const Icon(Icons.radio_button_unchecked,color:teal),title:Text(item)),
    ]))),
  ]);

  Widget slipsPage()=>shell('Slip Gaji','Daftar slip dan dokumen pengesahan.',[
    notice('Pembuatan PDF, tanda tangan bendahara, QR Code, kode unik, dan halaman verifikasi diaktifkan setelah data penggajian dan Google Drive tersambung.'),
    empty('Belum ada slip gaji','Belum ada transaksi penggajian yang diterbitkan.'),
  ]);

  Widget reportsPage()=>shell('Laporan','Ringkasan dan laporan administrasi penggajian.',[
    notice('Laporan mengambil data dari transaksi yang telah disahkan. Belum ada angka yang ditampilkan agar tidak menyesatkan.'),
    for(final item in [['Rekap Pegawai','Daftar pegawai dan jabatan',Icons.people_alt_outlined],['Rekap Penggajian','Total gaji per periode',Icons.payments_outlined],['Tunjangan dan Potongan','Rincian komponen gaji',Icons.account_balance_wallet_outlined],['Daftar Slip Gaji','Status penerbitan slip',Icons.receipt_long_outlined]])
      Card(child:ListTile(leading:Icon(item[2] as IconData,color:teal),title:Text(item[0] as String),subtitle:Text(item[1] as String),trailing:const Icon(Icons.lock_outline))),
  ]);

  Widget settingsPage()=>shell('Pengaturan','Pengaturan identitas dan koneksi sistem.',[
    Card(child:Column(children:const [
      ListTile(leading:Icon(Icons.school_outlined,color:teal),title:Text('Nama institusi'),subtitle:Text('SIT Qudwah')),
      Divider(height:1),
      ListTile(leading:Icon(Icons.storage_outlined,color:teal),title:Text('Database'),subtitle:Text('Google Sheets • belum tersambung')),
      Divider(height:1),
      ListTile(leading:Icon(Icons.cloud_outlined,color:teal),title:Text('Penyimpanan dokumen'),subtitle:Text('Google Drive • belum tersambung')),
      Divider(height:1),
      ListTile(leading:Icon(Icons.verified_user_outlined,color:teal),title:Text('Autentikasi'),subtitle:Text('Firebase Authentication • belum dikonfigurasi')),
    ])),
    const SizedBox(height:12),
    notice('Akun Direktur, Bendahara, dan Karyawan serta pembatasan akses harus diatur di backend. Pengaturan akun belum dapat diubah dari layar ini.'),
  ]);
}
