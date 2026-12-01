import 'package:firebase_core/firebase_core.dart';

class DefaultFirebaseOptions {
  static FirebaseOptions get currentPlatform => web;

  static const FirebaseOptions web = FirebaseOptions(
    apiKey: 'AIzaSyDiSibbBxpYEJZogojTbZVNgCKmF_EHvow',
    authDomain: 'aplikasi-gaji-556f3.firebaseapp.com',
    projectId: 'aplikasi-gaji-556f3',
    storageBucket: 'aplikasi-gaji-556f3.firebasestorage.app',
    messagingSenderId: '39595154830',
    appId: '1:39595154830:web:e6163d1ef8fd0d3a7018df',
    measurementId: 'G-VNJ4ZZP5B7',
  );
}
