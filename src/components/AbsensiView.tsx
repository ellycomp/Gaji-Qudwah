import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ClipboardCheck, Send, X, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { EmployeeRecipient } from '../types/payroll';
import { RapatView } from './RapatView';
import type { AttendanceDateLock } from '../services/payrollService';

const LESSONS = [
  ['07.00','07.30'],['07.30','08.00'],['08.00','08.30'],['08.30','09.00'],
  ['09.30','10.00'],['10.00','10.30'],['10.30','11.00'],['11.30','12.00'],
  ['12.00','12.30'],['12.30','13.00'],
];
// Jadwal khusus KB; jadwal kelas lain tetap menggunakan LESSONS.
const KB_LESSONS = [
  ['08.00','08.30'],['08.30','09.00'],['09.00','09.30'],
  ['10.00','10.30'],['10.30','11.00'],
];
const CLASSES = ['KB','SD Kelas 1','SD Kelas 2','SD Kelas 3','SD Kelas 4','SD Kelas 5','SD Kelas 6'];
const DAYS = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

type AttendanceRow = {id:string; employee_email:string; employee_name:string; attendance_date:string; attendance_type:'jam_pelajaran'|'harian'; class_group:string|null; lesson_number:number|null; start_time:string|null; end_time:string|null; attendance_status:string; note:string; verification_status:string; verifier_email:string|null};
interface Props { userEmail:string; userName:string; isAdmin:boolean; isVerifier:boolean; employees:EmployeeRecipient[]; dateLocks?:AttendanceDateLock[]; }
export const AbsensiView: React.FC<Props> = ({userEmail,userName,isAdmin,isVerifier,employees,dateLocks=[]}) => {
 const today = new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'});
 const [date,setDate]=useState(today);
 const [dateEnd,setDateEnd]=useState(today);
 const isLockedDate = (value:string) => dateLocks.some(lock => lock.lockType === 'attendance' && lock.isActive && value >= lock.startDate && value <= lock.endDate);
 const lockDescriptionForDate = (value:string) => dateLocks.find(lock => lock.lockType === 'attendance' && lock.isActive && value >= lock.startDate && value <= lock.endDate)?.description;

 const effectiveDates=useMemo(()=>{
  if(!isAdmin) return [date];
  if(!date||!dateEnd||dateEnd<date) return [];
  const result:string[]=[];
  const cursor=new Date(date+'T00:00:00Z');
  const end=new Date(dateEnd+'T00:00:00Z');
  while(cursor<=end && result.length<93){
   const day=cursor.getUTCDay();
   const dateValue=cursor.toISOString().slice(0,10);
   if(day>=1&&day<=5&&!dateLocks.some(lock => lock.lockType === 'attendance' && lock.isActive && dateValue >= lock.startDate && dateValue <= lock.endDate)) result.push(dateValue);
   cursor.setUTCDate(cursor.getUTCDate()+1);
  }
  return result;
 },[isAdmin,date,dateEnd,dateLocks]);
 const [type,setType]=useState<'jam_pelajaran'|'harian'>('jam_pelajaran');
 const [classGroup,setClassGroup]=useState(CLASSES[1]);
 const lessonSchedule = classGroup === 'KB' ? KB_LESSONS : LESSONS;
 const [lesson,setLesson]=useState('1');
 const [selectedLessons,setSelectedLessons]=useState<string[]>(['1']);
 const [note,setNote]=useState('');
 const [selectedEmails,setSelectedEmails]=useState<string[]>([userEmail.toLowerCase()]);
 const [rows,setRows]=useState<AttendanceRow[]>([]);
 const [busy,setBusy]=useState(false);
 const [deletingId,setDeletingId]=useState<string|null>(null);
 const [historyEmployee,setHistoryEmployee]=useState('');
 const [selectedHistoryIds,setSelectedHistoryIds]=useState<string[]>([]);
 const [bulkDeleting,setBulkDeleting]=useState(false);
 const [message,setMessage]=useState('');
 const [filter,setFilter]=useState<'pending'|'all'>('pending');
 const [attendancePage,setAttendancePage]=useState<'absensi'|'rapat'>('absensi');
 const people=useMemo(()=>employees.filter(e=>e.email).map(e=>({email:e.email!,name:e.fullName})),[employees]);
 const selectedPeople=people.filter(p=>selectedEmails.includes(p.email.toLowerCase()));
 const load=async()=>{
  let q=supabase.from('attendance_records').select('*').order('attendance_date',{ascending:false}).order('created_at',{ascending:false});
  if(!isVerifier) q=q.eq('employee_email',userEmail.toLowerCase());
  if(isVerifier && historyEmployee) q=q.eq('employee_email',historyEmployee);
  if(isVerifier && filter==='pending') q=q.eq('verification_status','Menunggu');
  const {data,error}=await q.limit(300);
  if(error){setMessage('Gagal memuat absensi: '+error.message);return;}
  setRows((data??[]) as AttendanceRow[]);
  setSelectedHistoryIds([]);
 };
 useEffect(()=>{void load();},[userEmail,isVerifier,filter,historyEmployee]);
 const submit=async()=>{
  setBusy(true);setMessage('');
  const targets = isAdmin ? selectedPeople : [{email:userEmail.toLowerCase(),name:userName}];
  if(!targets.length){setMessage('Pilih minimal satu nama pegawai.');setBusy(false);return;}
  if(!isAdmin && isLockedDate(date)){setMessage('Absensi dikunci: '+(lockDescriptionForDate(date) || 'Tanggal tidak dapat digunakan')+'.');setBusy(false);return;}
  if(!effectiveDates.length){setMessage('Tidak ada tanggal absensi yang dapat diisi. Tanggal yang termasuk dalam pengaturan kunci tidak dapat diisi.');setBusy(false);return;}
  if(isAdmin && dateEnd<date){setMessage('Tanggal akhir tidak boleh lebih awal dari tanggal mulai.');setBusy(false);return;}
  if(isAdmin && (new Date(dateEnd+'T00:00:00Z').getTime()-new Date(date+'T00:00:00Z').getTime())/86400000>92){setMessage('Rentang tanggal maksimal 93 hari.');setBusy(false);return;}
  const lessonsToSubmit = isAdmin ? selectedLessons : [lesson];
  if(type==='jam_pelajaran' && lessonsToSubmit.length===0){setMessage('Pilih minimal satu jam pelajaran.');setBusy(false);return;}
  const items: any[] = type==='jam_pelajaran'
   ? targets.flatMap(person=>effectiveDates.flatMap(attendance_date=>lessonsToSubmit.map(value=>{
      const index=Number(value)-1;
      return {employee_email:person.email.toLowerCase(),employee_name:person.name,attendance_type:type,class_group:classGroup,lesson_number:index+1,start_time:lessonSchedule[index][0],end_time:lessonSchedule[index][1],attendance_status:'Hadir',note:note.trim(),attendance_date};
     })))
   : targets.flatMap(person=>effectiveDates.map(attendance_date=>({employee_email:person.email.toLowerCase(),employee_name:person.name,attendance_type:type,class_group:null,lesson_number:null,start_time:null,end_time:null,attendance_status:'Hadir',note:note.trim(),attendance_date})));
  const {error}=await supabase.from('attendance_records').insert(items);
  if(error)setMessage('Gagal menyimpan absensi: '+error.message);
  else {setMessage(`Absensi berhasil dikirim untuk verifikasi: ${items.length} catatan untuk ${targets.length} pegawai (${effectiveDates.length} hari efektif${type==='jam_pelajaran'?`, ${lessonsToSubmit.length} jam pelajaran`:''}).`);setNote('');await load();}
  setBusy(false);
 };
 const verify=async(id:string,approved:boolean)=>{
  const {error}=await supabase.from('attendance_records').update({verification_status:approved?'Disetujui':'Ditolak',verifier_email:userEmail.toLowerCase(),verified_at:new Date().toISOString()}).eq('id',id);
  if(error)setMessage('Gagal memverifikasi: '+error.message);else {setMessage(approved?'Absensi disetujui.':'Absensi ditolak.');await load();}
 };
 const deleteSelectedAttendance=async()=>{
  if(!isAdmin || selectedHistoryIds.length===0) return;
  const count=selectedHistoryIds.length;
  if(!window.confirm('Hapus '+count+' catatan riwayat absensi yang dipilih? Data yang dihapus tidak dapat dikembalikan.')) return;
  setBulkDeleting(true);setMessage('');
  const {error}=await supabase.from('attendance_records').delete().in('id',selectedHistoryIds);
  if(error)setMessage('Gagal menghapus riwayat absensi: '+error.message);
  else {setRows(current=>current.filter(item=>!selectedHistoryIds.includes(item.id)));setSelectedHistoryIds([]);setMessage(count+' catatan riwayat absensi berhasil dihapus.');}
  setBulkDeleting(false);
 };
 const deleteAttendance=async(row:AttendanceRow)=>{
  if(!isAdmin) return;
  const confirmed=window.confirm(`Hapus riwayat absensi ${row.employee_name} tanggal ${row.attendance_date}? Data yang dihapus tidak dapat dikembalikan.`);
  if(!confirmed) return;
  setDeletingId(row.id);setMessage('');
  const {error}=await supabase.from('attendance_records').delete().eq('id',row.id);
  if(error)setMessage('Gagal menghapus riwayat absensi: '+error.message);
  else {setRows(current=>current.filter(item=>item.id!==row.id));setMessage('Riwayat absensi berhasil dihapus.');}
  setDeletingId(null);
 };
 return <div className="screen-enter flex flex-col gap-5">
  {isVerifier && <div className="grid grid-cols-2 gap-2">
   <button type="button" onClick={()=>setAttendancePage('absensi')} className={`rounded-xl px-4 py-3 text-sm font-semibold border ${attendancePage==='absensi'?'bg-[#D3E4FF] border-[#005EA4]':'bg-white'}`}>Absensi Guru/Karyawan</button>
   <button type="button" onClick={()=>setAttendancePage('rapat')} className={`rounded-xl px-4 py-3 text-sm font-semibold border ${attendancePage==='rapat'?'bg-[#D3E4FF] border-[#005EA4]':'bg-white'}`}>Absensi Rapat</button>
  </div>}
  {isVerifier && attendancePage==='rapat' ? <RapatView userEmail={userEmail} canManage={isAdmin || isVerifier} isAdmin={isAdmin} dateLocks={dateLocks}/> : <>
  <div><h2 className="text-xl font-bold text-[#0B1C30]">Absensi Guru & Karyawan</h2><p className="text-sm text-[#64748B]">Hari kerja efektif Senin–Jumat · WIB</p></div>
  <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-4">
   <h3 className="font-semibold flex items-center gap-2"><CalendarDays className="w-5 h-5 text-[#005EA4]"/> Isi Absensi</h3>
   {isAdmin && people.length>0 && <div className="flex flex-col gap-2"><div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">Nama pegawai (dapat memilih lebih dari satu)</span><span className="text-xs text-[#64748B]">{selectedPeople.length} dipilih</span></div><div className="flex gap-2"><button type="button" onClick={()=>setSelectedEmails(people.map(p=>p.email.toLowerCase()))} className="rounded-lg border px-3 py-2 text-xs font-semibold">Pilih Semua</button><button type="button" onClick={()=>setSelectedEmails([])} className="rounded-lg border px-3 py-2 text-xs font-semibold">Hapus Pilihan</button></div><div className="max-h-56 overflow-y-auto rounded-xl border p-2 grid grid-cols-1 sm:grid-cols-2 gap-2">{people.map(p=>{const email=p.email.toLowerCase();const checked=selectedEmails.includes(email);return <label key={email} className={`flex items-center gap-2 rounded-lg border p-3 cursor-pointer ${checked?'border-[#005EA4] bg-[#D3E4FF]':'border-[#E2E8F0] bg-white'}`}><input type="checkbox" checked={checked} onChange={e=>setSelectedEmails(current=>e.target.checked?[...current,email]:current.filter(value=>value!==email))}/><span className="text-sm">{p.name}</span></label>;})}</div></div>}
   {isAdmin ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><label className="text-sm flex flex-col gap-1">Tanggal mulai<input type="date" value={date} onChange={e=>setDate(e.target.value)} className="min-h-11 border rounded-xl px-3"/></label><label className="text-sm flex flex-col gap-1">Tanggal akhir<input type="date" min={date} value={dateEnd} onChange={e=>setDateEnd(e.target.value)} className="min-h-11 border rounded-xl px-3"/></label><p className="sm:col-span-2 rounded-xl bg-blue-50 p-3 text-xs text-blue-800">Admin dapat mengisi beberapa hari sekaligus. Sistem otomatis hanya memilih Senin–Jumat dan melewati Sabtu–Minggu. {effectiveDates.length} hari efektif terpilih{effectiveDates.length>0?`: ${effectiveDates[0]} s.d. ${effectiveDates[effectiveDates.length-1]}`:'.'}</p></div> : <label className="text-sm flex flex-col gap-1">Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)} className="min-h-11 border rounded-xl px-3"/></label>}

   {dateLocks.filter(lock=>lock.lockType==='attendance' && lock.isActive).length>0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><strong>Tanggal dikunci:</strong> {dateLocks.filter(lock=>lock.isActive).map(lock=>`${lock.startDate}–${lock.endDate}: ${lock.description}`).join(' · ')}. Tanggal tersebut tidak dapat digunakan untuk absensi.</div>}
   {isLockedDate(date) && !isAdmin && <p className="text-xs text-red-700 font-semibold">Tanggal yang dipilih dikunci: {lockDescriptionForDate(date)}.</p>}
   <div className="grid grid-cols-2 gap-2">
    <button type="button" onClick={()=>setType('jam_pelajaran')} className={`rounded-xl p-3 border text-sm font-semibold ${type==='jam_pelajaran'?'bg-[#D3E4FF] border-[#005EA4]':'bg-white'}`}>Per Jam Pelajaran</button>
    <button type="button" onClick={()=>setType('harian')} className={`rounded-xl p-3 border text-sm font-semibold ${type==='harian'?'bg-[#D3E4FF] border-[#005EA4]':'bg-white'}`}>Per Hari Kerja</button>
   </div>
   {type==='jam_pelajaran' && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
    <label className="text-sm flex flex-col gap-1">Kelas<select value={classGroup} onChange={e=>{setClassGroup(e.target.value);setLesson('1');setSelectedLessons(['1']);}} className="min-h-11 border rounded-xl px-3">{CLASSES.map(v=><option key={v}>{v}</option>)}</select></label>
    <div className="text-sm flex flex-col gap-2"><span className="font-medium">Jam pelajaran{isAdmin?' (dapat memilih lebih dari satu)':''}</span>{isAdmin?<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{lessonSchedule.map((v,i)=>{const value=String(i+1);const checked=selectedLessons.includes(value);return <label key={value} className={`flex items-center gap-2 rounded-xl border p-3 cursor-pointer ${checked?'border-[#005EA4] bg-[#D3E4FF]':'border-[#E2E8F0] bg-white'}`}><input type="checkbox" checked={checked} onChange={e=>setSelectedLessons(current=>e.target.checked?[...current,value]:current.filter(item=>item!==value))}/><span>Jam {i+1} · {v[0]}–{v[1]}</span></label>;})}</div>:<select value={lesson} onChange={e=>setLesson(e.target.value)} className="min-h-11 border rounded-xl px-3">{lessonSchedule.map((v,i)=><option key={i} value={i+1}>Jam {i+1} · {v[0]}–{v[1]}</option>)}</select>}</div>
   </div>}
   <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800"><span className="font-semibold">Kehadiran: Hadir</span> — absensi hanya mencatat kehadiran.</div>
   <label className="text-sm flex flex-col gap-1">Catatan (opsional)<textarea value={note} onChange={e=>setNote(e.target.value)} rows={2} className="border rounded-xl p-3" placeholder="Keterangan tambahan"/></label>
   <button disabled={busy || (!isAdmin && isLockedDate(date))} onClick={()=>void submit()} className="min-h-11 rounded-xl bg-[#005EA4] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60"><Send className="w-4 h-4"/>{busy?'Menyimpan...':'Kirim Absensi'}</button>
   {message&&<p role="status" className="text-sm text-[#005EA4]">{message}</p>}
  </section>
  <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm">
   <div className="flex flex-wrap justify-between items-center gap-2 mb-3"><h3 className="font-semibold flex items-center gap-2"><ClipboardCheck className="w-5 h-5"/> {isAdmin?'Riwayat Absensi Guru & Karyawan':isVerifier?'Verifikasi Absensi':'Riwayat Absensi Saya'}</h3>{isVerifier&&<button onClick={()=>setFilter(filter==='pending'?'all':'pending')} className="text-xs rounded-lg border px-3 py-2">{filter==='pending'?'Lihat Semua':'Menunggu Verifikasi'}</button>}</div>
   {isAdmin&&<div className="mb-3 flex flex-col gap-2"><label className="text-sm font-medium">Tampilkan riwayat per guru/karyawan<select value={historyEmployee} onChange={e=>setHistoryEmployee(e.target.value)} className="mt-1 min-h-11 w-full border rounded-xl px-3"><option value="">Semua guru dan karyawan</option>{people.map(p=><option key={p.email} value={p.email.toLowerCase()}>{p.name}</option>)}</select></label><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>setSelectedHistoryIds(rows.map(r=>r.id))} disabled={!rows.length} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">Pilih Semua ({rows.length})</button><button type="button" onClick={()=>setSelectedHistoryIds([])} disabled={!selectedHistoryIds.length} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">Batal Pilihan</button><span className="text-xs text-[#64748B]">{selectedHistoryIds.length} catatan dipilih</span><button type="button" onClick={()=>void deleteSelectedAttendance()} disabled={!selectedHistoryIds.length||bulkDeleting} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Trash2 className="w-4 h-4"/>{bulkDeleting?'Menghapus...':'Hapus yang Dipilih'}</button></div></div>}
   {rows.length===0?<p className="text-sm text-[#64748B] py-5 text-center">Belum ada data absensi.</p>:<div className="flex flex-col gap-3">{rows.map(r=><article key={r.id} className="border rounded-xl p-3 flex flex-col gap-2">
    <div className="flex items-start gap-2"><div className="flex-1"><p className="font-semibold text-sm">{r.employee_name}</p><p className="text-xs text-[#64748B]">{r.attendance_date} · {DAYS[new Date(r.attendance_date+'T12:00:00').getDay()]}</p></div>{isAdmin&&<input aria-label={`Pilih absensi ${r.employee_name} tanggal ${r.attendance_date}`} type="checkbox" checked={selectedHistoryIds.includes(r.id)} onChange={e=>setSelectedHistoryIds(current=>e.target.checked?[...current,r.id]:current.filter(id=>id!==r.id))} className="mt-1 h-4 w-4"/>}<span className={`text-xs font-semibold rounded-full px-2 py-1 h-fit ${r.verification_status==='Disetujui'?'bg-green-100 text-green-800':r.verification_status==='Ditolak'?'bg-red-100 text-red-800':'bg-amber-100 text-amber-800'}`}>{r.verification_status}</span></div>
    <p className="text-sm">{r.attendance_type==='harian'?'Absensi harian':`${r.class_group} · Jam ${r.lesson_number} · ${r.start_time}–${r.end_time}`} · <b>{r.attendance_status}</b></p>{r.note&&<p className="text-xs text-[#64748B]">{r.note}</p>}
    {isVerifier&&r.verification_status==='Menunggu'&&<div className="flex gap-2"><button onClick={()=>void verify(r.id,true)} className="flex-1 rounded-lg bg-green-700 text-white py-2 text-xs font-semibold"><Check className="inline w-4 h-4 mr-1"/>Setujui</button><button onClick={()=>void verify(r.id,false)} className="flex-1 rounded-lg bg-red-600 text-white py-2 text-xs font-semibold"><X className="inline w-4 h-4 mr-1"/>Tolak</button></div>}
    {isAdmin&&<button type="button" disabled={deletingId===r.id} onClick={()=>void deleteAttendance(r)} className="self-end inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"><Trash2 className="w-4 h-4"/>{deletingId===r.id?'Menghapus...':'Hapus Riwayat'}</button>}
   </article>)}</div>}
  </section>
  </>}
 </div>;
};
