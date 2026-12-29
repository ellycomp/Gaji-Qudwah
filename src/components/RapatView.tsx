import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock3, Play, Square, Trash2, Users, ClipboardPlus, Send, CheckCircle2, XCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../types/payroll';
import type { AttendanceDateLock } from '../services/payrollService';

type Employee = { id: string; full_name: string; email: string | null; role: string; position: string | null };
type Participant = { employee_email: string; employee_name: string };
type Meeting = {
  id: string; title: string; started_at: string; ended_at: string | null;
  duration_minutes: number; status: 'Berlangsung' | 'Selesai';
  recording_type?: 'langsung' | 'susulan';
  meeting_participants?: { id: string; employee_email: string; employee_name: string }[];
};
type BackfillRequest = {
  id: string; title: string; meeting_date: string; duration_hours: number;
  duration_minutes: number; participants: Participant[]; reason: string;
  created_by_email: string; submitted_at: string;
  status: 'Menunggu Verifikasi' | 'Disetujui' | 'Ditolak';
  reviewed_by_email: string | null; review_note: string | null;
};
const RATE_PER_HOUR = 2500;
const MEETING_TU_EMAIL = 'yudistiraelisabakti@gmail.com';
const todayWib = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
const formatDateTime = (value: string) => new Date(value).toLocaleString('id-ID', {
  timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short'
});
const formatDate = (value: string) => new Date(value + 'T12:00:00').toLocaleDateString('id-ID', {
  timeZone: 'Asia/Jakarta', dateStyle: 'long'
});
const billing = (minutes: number) => Math.round(minutes * RATE_PER_HOUR / 60);
const elapsedMinutes = (start: string, end?: string | null) => Math.max(0, Math.ceil((new Date(end || Date.now()).getTime() - new Date(start).getTime()) / 60000));

interface Props { userEmail: string; canManage: boolean; isAdmin: boolean; dateLocks?: AttendanceDateLock[]; }
export const RapatView: React.FC<Props> = ({ userEmail, canManage, isAdmin, dateLocks=[] }) => {
  const isMeetingDateLocked = (value:string) => dateLocks.some(lock => lock.lockType==='meeting' && lock.isActive && value>=lock.startDate && value<=lock.endDate);
  const meetingLockDescription = (value:string) => dateLocks.find(lock => lock.lockType==='meeting' && lock.isActive && value>=lock.startDate && value<=lock.endDate)?.description;
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [requests, setRequests] = useState<BackfillRequest[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [backfillSelected, setBackfillSelected] = useState<string[]>([]);
  const [title, setTitle] = useState('Rapat');
  const [backfillTitle, setBackfillTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(todayWib());
  const [durationHours, setDurationHours] = useState('1');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [requestFilter, setRequestFilter] = useState<'Menunggu Verifikasi' | 'Semua'>('Menunggu Verifikasi');
  const canDeleteHistory = isAdmin;

  const load = async () => {
    setLoading(true);
    const [peopleResult, meetingResult, requestResult] = await Promise.all([
      supabase.from('employees').select('id,full_name,email,role,position').not('email','is',null).order('full_name'),
      supabase.from('meeting_sessions').select('id,title,started_at,ended_at,duration_minutes,status,recording_type,meeting_participants(id,employee_email,employee_name)').order('started_at',{ascending:false}).limit(100),
      supabase.from('meeting_backfill_requests').select('*').order('submitted_at',{ascending:false}).limit(100)
    ]);
    if (peopleResult.error) setMessage('Gagal memuat daftar pegawai: ' + peopleResult.error.message);
    else setEmployees((peopleResult.data ?? []) as Employee[]);
    if (meetingResult.error) setMessage('Gagal memuat riwayat rapat: ' + meetingResult.error.message);
    else setMeetings((meetingResult.data ?? []) as Meeting[]);
    if (requestResult.error) setMessage('Gagal memuat pengajuan rapat susulan: ' + requestResult.error.message);
    else setRequests((requestResult.data ?? []) as BackfillRequest[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const activeMeeting = useMemo(() => meetings.find(m => m.status === 'Berlangsung'), [meetings]);
  const toggle = (email: string) => setSelected(current => current.includes(email) ? current.filter(v => v !== email) : [...current, email]);
  const toggleBackfill = (email: string) => setBackfillSelected(current => current.includes(email) ? current.filter(v => v !== email) : [...current, email]);

  const startMeeting = async () => {
    if (!canManage || selected.length === 0 || activeMeeting) return;
    if (isMeetingDateLocked(todayWib())) { setMessage('Absensi rapat dikunci: '+(meetingLockDescription(todayWib()) || 'Tanggal tidak dapat digunakan')+'.'); return; }
    setBusy(true); setMessage('');
    const participants = employees.filter(e => e.email && selected.includes(e.email.toLowerCase()));
    const { data, error } = await supabase.from('meeting_sessions')
      .insert({ title: title.trim() || 'Rapat', created_by_email: userEmail.toLowerCase() })
      .select('id').single();
    if (error || !data) {
      setMessage('Gagal memulai rapat: ' + (error?.message || 'Data rapat tidak diterima.'));
    } else {
      const { error: participantError } = await supabase.from('meeting_participants').insert(
        participants.map(e => ({ meeting_id: data.id, employee_email: e.email!.toLowerCase(), employee_name: e.full_name }))
      );
      if (participantError) {
        await supabase.from('meeting_sessions').delete().eq('id', data.id);
        setMessage('Gagal menyimpan peserta rapat: ' + participantError.message);
      } else {
        setSelected([]);
        setMessage('Rapat dimulai. Waktu mulai tercatat otomatis.');
        await load();
      }
    }
    setBusy(false);
  };

  const submitBackfill = async () => {
    const hours = Number(durationHours);
    if (!canManage || !backfillTitle.trim() || !meetingDate || !Number.isFinite(hours) || hours <= 0 || hours > 24 || !reason.trim() || backfillSelected.length === 0) {
      setMessage('Lengkapi agenda, tanggal, durasi (lebih dari 0 sampai 24 jam), peserta, dan alasan pengajuan.');
      return;
    }
    if (isMeetingDateLocked(meetingDate)) { setMessage('Pengajuan absensi rapat dikunci: '+(meetingLockDescription(meetingDate) || 'Tanggal tidak dapat digunakan')+'.'); return; }
    if (meetingDate > todayWib()) {
      setMessage('Tanggal rapat susulan tidak boleh di masa mendatang.');
      return;
    }
    const participants = employees
      .filter(e => e.email && backfillSelected.includes(e.email.toLowerCase()))
      .map(e => ({ employee_email: e.email!.toLowerCase(), employee_name: e.full_name }));
    setBusy(true); setMessage('');
    const { error } = await supabase.from('meeting_backfill_requests').insert({
      title: backfillTitle.trim(),
      meeting_date: meetingDate,
      duration_hours: Math.round(hours * 100) / 100,
      participants,
      reason: reason.trim(),
      created_by_email: userEmail.toLowerCase()
    });
    if (error) setMessage('Gagal mengirim pengajuan rapat susulan: ' + error.message);
    else {
      setBackfillTitle(''); setDurationHours('1'); setReason(''); setBackfillSelected([]);
      setMessage('Pengajuan rapat susulan berhasil dikirim dan menunggu verifikasi Admin.');
      await load();
    }
    setBusy(false);
  };

  const reviewBackfill = async (request: BackfillRequest, approved: boolean) => {
    if (!isAdmin || busy || request.status !== 'Menunggu Verifikasi') return;
    const action = approved ? 'menyetujui' : 'menolak';
    if (!window.confirm(`Anda akan ${action} pengajuan rapat "${request.title}" tanggal ${request.meeting_date}. ${approved ? 'Setelah disetujui, honor peserta otomatis masuk perhitungan gaji.' : 'Pengajuan yang ditolak tidak dihitung sebagai honor.'}`)) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.from('meeting_backfill_requests').update({
        status: approved ? 'Disetujui' : 'Ditolak',
        reviewed_by_email: userEmail.toLowerCase(),
        reviewed_at: new Date().toISOString()
      }).eq('id', request.id).eq('status', 'Menunggu Verifikasi').select('id,status').maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Data tidak berubah. Pastikan akun yang digunakan adalah Admin dan pengajuan masih menunggu verifikasi.');
      setMessage(approved ? 'Pengajuan disetujui. Data rapat dan honor peserta sudah masuk ke sistem.' : 'Pengajuan rapat susulan ditolak.');
      await load();
    } catch (err) {
      const detail = err && typeof err === 'object'
        ? [
            (err as { message?: string }).message,
            (err as { code?: string }).code ? 'Kode: ' + (err as { code?: string }).code : '',
            (err as { details?: string }).details ? 'Detail: ' + (err as { details?: string }).details : '',
            (err as { hint?: string }).hint ? 'Petunjuk: ' + (err as { hint?: string }).hint : ''
          ].filter(Boolean).join(' · ')
        : err instanceof Error ? err.message : String(err);
      setMessage('Gagal memverifikasi pengajuan: ' + (detail || 'Terjadi kesalahan yang belum dapat diidentifikasi.'));
    } finally {
      setBusy(false);
    }
  };

  const deleteMeeting = async (meeting: Meeting) => {
    if (!canDeleteHistory || meeting.status !== 'Selesai') return;
    const attendeeCount = meeting.meeting_participants?.length ?? 0;
    const confirmed = window.confirm(`Hapus riwayat rapat "${meeting.title}" beserta ${attendeeCount} data peserta? Data billing rapat ini juga akan dikeluarkan dari perhitungan gaji. Tindakan ini tidak dapat dibatalkan.`);
    if (!confirmed) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.from('meeting_sessions').delete().eq('id', meeting.id).eq('status', 'Selesai');
    if (error) setMessage('Gagal menghapus riwayat rapat: ' + error.message);
    else { setMessage('Riwayat rapat berhasil dihapus.'); await load(); }
    setBusy(false);
  };

  const deleteAllMeetingHistory = async () => {
    if (!isAdmin) return;
    const completed = meetings.filter(m => m.status === 'Selesai');
    if (completed.length === 0) { setMessage('Belum ada riwayat rapat yang dapat dihapus.'); return; }
    const confirmed = window.confirm('Hapus SEMUA riwayat rapat selesai (' + completed.length + ' rapat) beserta seluruh peserta? Data billing terkait juga akan dikeluarkan dari perhitungan gaji. Tindakan ini tidak dapat dibatalkan.');
    if (!confirmed) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.from('meeting_sessions').delete().eq('status', 'Selesai');
    if (error) setMessage('Gagal menghapus seluruh riwayat rapat: ' + error.message);
    else { setMessage('Seluruh riwayat rapat selesai berhasil dihapus.'); await load(); }
    setBusy(false);
  };

  const finishMeeting = async (meeting: Meeting) => {
    if (!canManage || meeting.status !== 'Berlangsung') return;
    if (!window.confirm('Akhiri rapat sekarang? Sistem akan mencatat waktu selesai dan menghitung honor peserta.')) return;
    setBusy(true); setMessage('');
    const { error } = await supabase.from('meeting_sessions').update({ ended_at: new Date().toISOString() }).eq('id', meeting.id).is('ended_at', null);
    if (error) setMessage('Gagal mengakhiri rapat: ' + error.message);
    else { setMessage('Rapat selesai. Durasi dan billing honor telah dihitung.'); await load(); }
    setBusy(false);
  };

  return <div className="screen-enter flex flex-col gap-5">
    <div><h2 className="text-xl font-bold text-[#0B1C30]">Absensi Rapat</h2><p className="text-sm text-[#64748B]">Pilih peserta yang hadir, mulai rapat, lalu akhiri saat rapat selesai. Rapat yang terlewat dapat diajukan sebagai rapat susulan.</p></div>
    {dateLocks.some(lock=>lock.lockType==='meeting' && lock.isActive) && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><strong>Tanggal rapat dikunci:</strong> {dateLocks.filter(lock=>lock.lockType==='meeting' && lock.isActive).map(lock=>`${lock.startDate}–${lock.endDate}: ${lock.description}`).join(' · ')}.</div>}
    {isMeetingDateLocked(todayWib()) && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">Absensi rapat hari ini dikunci: {meetingLockDescription(todayWib())}.</div>}
    {message && <div role="status" className="p-3 rounded-xl bg-[#EAF1FF] text-[#17436B] text-sm">{message}</div>}
    {canManage && <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-4">
      <h3 className="font-semibold flex items-center gap-2"><Users className="w-5 h-5 text-[#005EA4]"/> Daftar Peserta Rapat Langsung</h3>
      <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Nama / Agenda Rapat</span><input value={title} onChange={e=>setTitle(e.target.value)} disabled={Boolean(activeMeeting)} className="min-h-11 rounded-xl border border-[#CBD5E1] px-3" placeholder="Contoh: Rapat Guru Pekanan"/></label>
      {loading ? <p className="text-sm text-slate-500">Memuat daftar pegawai…</p> : <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto">
        {employees.map(e => { const email=e.email!.toLowerCase(); const checked=selected.includes(email); return <button key={e.id} type="button" disabled={Boolean(activeMeeting)} onClick={()=>toggle(email)} className={`flex items-center gap-3 text-left p-3 rounded-xl border ${checked?'border-[#005EA4] bg-[#EAF1FF]':'border-[#E2E8F0] bg-white'} disabled:opacity-60`}>
          <span className={`w-6 h-6 rounded-full flex items-center justify-center border ${checked?'bg-[#005EA4] text-white border-[#005EA4]':'border-slate-300'}`}>{checked&&<Check className="w-4 h-4"/>}</span>
          <span className="min-w-0"><span className="block text-sm font-semibold truncate">{e.full_name}</span><span className="block text-xs text-slate-500">{e.role}{e.position?' · '+e.position:''}</span></span>
        </button>; })}
        {employees.length===0&&<p className="text-sm text-slate-500">Belum ada pegawai dengan email terdaftar.</p>}
      </div>}
      <div className="flex items-center justify-between gap-3 text-sm"><span>{selected.length} peserta dipilih</span><span className="font-semibold">Tarif {formatRupiah(RATE_PER_HOUR)} / jam / orang</span></div>
      <button type="button" disabled={busy||loading||selected.length===0||Boolean(activeMeeting)} onClick={()=>void startMeeting()} className="min-h-12 rounded-xl bg-[#006E1C] text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"><Play className="w-4 h-4"/> {busy?'Memproses…':'Mulai Rapat'}</button>
    </section>}
    {activeMeeting && <section className="bg-[#FFF7E6] rounded-2xl p-4 border border-[#F3D49A] flex flex-col gap-3">
      <div className="flex items-center gap-2 font-semibold text-[#7A4A00]"><Clock3 className="w-5 h-5"/> Rapat sedang berlangsung</div>
      <p className="font-bold text-lg">{activeMeeting.title}</p>
      <p className="text-sm">Mulai: {formatDateTime(activeMeeting.started_at)}</p>
      <p className="text-sm">Peserta: {activeMeeting.meeting_participants?.map(p=>p.employee_name).join(', ') || '—'}</p>
      <p className="text-sm font-semibold">Durasi berjalan: {elapsedMinutes(activeMeeting.started_at)} menit</p>
      {canManage && <button type="button" disabled={busy} onClick={()=>void finishMeeting(activeMeeting)} className="min-h-12 rounded-xl bg-[#BA1A1A] text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"><Square className="w-4 h-4"/> Akhiri Rapat</button>}
    </section>}

    {canManage && <section className="relative z-30 bg-white rounded-2xl p-4 sm:p-5 border border-[#B8D5F2] shadow-sm flex flex-col gap-4">
      <div><h3 className="font-semibold flex items-center gap-2"><ClipboardPlus className="w-5 h-5 text-[#005EA4]"/> Ajukan Absensi Rapat Susulan</h3><p className="text-xs text-slate-500 mt-1">Untuk rapat yang sudah berlangsung tetapi belum tercatat. Pengajuan hanya dihitung sebagai honor setelah disetujui Admin.</p></div>
      <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Nama / Agenda Rapat</span><input value={backfillTitle} onChange={e=>setBackfillTitle(e.target.value)} className="min-h-11 rounded-xl border border-[#CBD5E1] px-3" placeholder="Contoh: Rapat Evaluasi Bulanan"/></label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Tanggal Rapat</span><input type="date" max={todayWib()} value={meetingDate} onChange={e=>setMeetingDate(e.target.value)} className="min-h-11 rounded-xl border border-[#CBD5E1] px-3"/></label>
        <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Durasi Rapat (jam)</span><input type="number" min="0.01" max="24" step="0.25" value={durationHours} onChange={e=>setDurationHours(e.target.value)} className="min-h-11 rounded-xl border border-[#CBD5E1] px-3" placeholder="Misalnya 1.5"/><span className="text-xs text-slate-500">Boleh desimal, misalnya 0,5 · 1 · 1,5 · 2 jam.</span></label>
      </div>
      <div className="rounded-xl bg-[#F1F6FC] p-3 text-sm flex items-center justify-between gap-2"><span>Estimasi honor per peserta</span><strong className="text-[#005EA4]">{formatRupiah(Number(durationHours)>0?Math.round(Number(durationHours)*RATE_PER_HOUR):0)}</strong></div>
      <div className="flex flex-col gap-2"><span className="text-sm font-medium">Peserta yang hadir</span><div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto">
        {employees.map(e=>{const email=e.email!.toLowerCase();const checked=backfillSelected.includes(email);return <button key={e.id} type="button" onClick={()=>toggleBackfill(email)} className={`flex items-center gap-3 text-left p-3 rounded-xl border ${checked?'border-[#005EA4] bg-[#EAF1FF]':'border-[#E2E8F0] bg-white'}`}><span className={`w-6 h-6 rounded-full flex items-center justify-center border ${checked?'bg-[#005EA4] text-white border-[#005EA4]':'border-slate-300'}`}>{checked&&<Check className="w-4 h-4"/>}</span><span className="min-w-0"><span className="block text-sm font-semibold truncate">{e.full_name}</span><span className="block text-xs text-slate-500">{e.role}</span></span></button>;})}
      </div><span className="text-xs text-slate-500">{backfillSelected.length} peserta dipilih</span></div>
      <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Alasan / Keterangan Absensi Susulan</span><textarea rows={3} value={reason} onChange={e=>setReason(e.target.value)} className="rounded-xl border border-[#CBD5E1] p-3" placeholder="Jelaskan mengapa rapat belum tercatat saat berlangsung."/></label>
      <div className="text-xs text-slate-500">Pengaju: {userEmail} · Verifikasi hanya oleh Admin.{loading ? " Daftar pegawai masih dimuat; tombol pengajuan tetap dapat digunakan setelah peserta dipilih." : ""}</div>
      <button type="button" disabled={busy} onClick={()=>void submitBackfill()} onTouchEnd={(event)=>{ event.stopPropagation(); }} className="relative z-40 pointer-events-auto touch-manipulation cursor-pointer min-h-14 w-full rounded-xl bg-[#005EA4] text-white font-semibold inline-flex items-center justify-center gap-2 shadow-md disabled:opacity-50"><Send className="w-4 h-4"/>{busy?'Mengirim pengajuan…':'Kirim Pengajuan Susulan'}</button>
    </section>}

    <section className="relative z-30 bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Pengajuan Rapat Susulan</h3>
        <button type="button" onClick={()=>setRequestFilter(requestFilter==='Menunggu Verifikasi'?'Semua':'Menunggu Verifikasi')} className="rounded-lg border px-3 py-2 text-xs font-semibold">{requestFilter==='Menunggu Verifikasi'?'Lihat Semua':'Hanya Menunggu'}</button>
      </div>
      {(requestFilter==='Semua'?requests:requests.filter(r=>r.status==='Menunggu Verifikasi')).map(r=><article key={r.id} className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col gap-2">
        <div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">{r.title}</strong><span className={`text-xs font-semibold rounded-full px-2 py-1 h-fit ${r.status==='Disetujui'?'bg-green-100 text-green-800':r.status==='Ditolak'?'bg-red-100 text-red-800':'bg-amber-100 text-amber-800'}`}>{r.status}</span></div>
        <p className="text-sm">{formatDate(r.meeting_date)} · {Number(r.duration_hours)} jam · {r.participants?.length??0} peserta</p>
        <p className="text-xs text-slate-600">Pengaju: {r.created_by_email}</p><p className="text-sm">{r.reason}</p>
        <div className="text-xs text-slate-600">{(r.participants??[]).map(p=>p.employee_name).join(' · ')}</div>
        <div className="text-sm font-semibold">Honor per peserta: {formatRupiah(billing(Number(r.duration_minutes)||Math.round(Number(r.duration_hours)*60)))}</div>
        {isAdmin&&r.status==='Menunggu Verifikasi'&&<div className="relative z-40 flex gap-2 pt-2"><button type="button" disabled={busy} onClick={()=>void reviewBackfill(r,true)} className="relative z-40 pointer-events-auto touch-manipulation cursor-pointer flex-1 min-h-12 rounded-xl bg-green-700 text-white text-sm font-bold shadow-md disabled:opacity-50"><CheckCircle2 className="inline w-4 h-4 mr-1"/>{busy?'Memproses…':'Setujui'}</button><button type="button" disabled={busy} onClick={()=>void reviewBackfill(r,false)} className="relative z-40 pointer-events-auto touch-manipulation cursor-pointer flex-1 min-h-12 rounded-xl bg-red-600 text-white text-sm font-bold shadow-md disabled:opacity-50"><XCircle className="inline w-4 h-4 mr-1"/>{busy?'Memproses…':'Tolak'}</button></div>}
      </article>)}
      {!loading&&(requestFilter==='Semua'?requests.length===0:requests.every(r=>r.status!=='Menunggu Verifikasi'))&&<p className="text-sm text-slate-500">Belum ada pengajuan rapat susulan.</p>}
    </section>

    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Riwayat Rapat</h3>
        {isAdmin && <button type="button" disabled={busy || loading || meetings.every(m=>m.status!=='Selesai')} onClick={()=>void deleteAllMeetingHistory()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"><Trash2 className="w-4 h-4"/>Hapus Semua Riwayat</button>}
      </div>
      {loading ? <p className="text-sm text-slate-500">Memuat riwayat…</p> : meetings.filter(m=>m.status==='Selesai').map(m => {
        const minutes=Number(m.duration_minutes)||elapsedMinutes(m.started_at,m.ended_at);
        const attendees=m.meeting_participants??[];
        return <article key={m.id} className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col gap-2">
          <div className="flex justify-between gap-3"><strong className="text-sm">{m.title}</strong><span className="text-xs font-semibold text-[#006E1C]">{m.recording_type==='susulan'?'Rapat Susulan':'Rapat Langsung'}</span></div>
          <p className="text-xs text-slate-500">{formatDateTime(m.started_at)} – {m.ended_at?formatDateTime(m.ended_at):'—'}</p>
          <p className="text-sm">{minutes} menit · {attendees.length} peserta</p>
          <div className="text-sm font-semibold">Total billing: {formatRupiah(billing(minutes)*attendees.length)}</div>
          <div className="text-xs text-slate-600">{attendees.map(p=>p.employee_name+' ('+formatRupiah(billing(minutes))+')').join(' · ')}</div>
          {canDeleteHistory && <button type="button" disabled={busy} onClick={()=>void deleteMeeting(m)} className="self-start mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"><Trash2 className="w-4 h-4"/>{busy?'Memproses…':'Hapus Riwayat Rapat'}</button>}
        </article>;
      })}
      {!loading&&meetings.every(m=>m.status!=='Selesai')&&<p className="text-sm text-slate-500">Belum ada rapat yang selesai.</p>}
    </section>
  </div>;
};
