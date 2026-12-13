import React, { useEffect, useMemo, useState } from 'react';
import { Check, Clock3, Play, Square, Trash2, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../types/payroll';

type Employee = { id: string; full_name: string; email: string | null; role: string; position: string | null };
type Meeting = {
  id: string; title: string; started_at: string; ended_at: string | null;
  duration_minutes: number; status: 'Berlangsung' | 'Selesai';
  meeting_participants?: { id: string; employee_email: string; employee_name: string }[];
};
const RATE_PER_HOUR = 2500;
const MEETING_TU_EMAIL = 'yudistiraelisabakti@gmail.com';
const formatDateTime = (value: string) => new Date(value).toLocaleString('id-ID', {
  timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short'
});
const billing = (minutes: number) => Math.round(minutes * RATE_PER_HOUR / 60);
const elapsedMinutes = (start: string, end?: string | null) => Math.max(0, Math.ceil((new Date(end || Date.now()).getTime() - new Date(start).getTime()) / 60000));

interface Props { userEmail: string; canManage: boolean; isAdmin: boolean; }
export const RapatView: React.FC<Props> = ({ userEmail, canManage, isAdmin }) => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [title, setTitle] = useState('Rapat');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  // Admin dapat menghapus; operator TU Elisa hanya dapat mengelola rapat.
  const canDeleteHistory = isAdmin;

  const load = async () => {
    setLoading(true);
    const [peopleResult, meetingResult] = await Promise.all([
      supabase.from('employees').select('id,full_name,email,role,position').not('email','is',null).order('full_name'),
      supabase.from('meeting_sessions').select('id,title,started_at,ended_at,duration_minutes,status,meeting_participants(id,employee_email,employee_name)').order('started_at',{ascending:false}).limit(50)
    ]);
    if (peopleResult.error) setMessage('Gagal memuat daftar pegawai: ' + peopleResult.error.message);
    else setEmployees((peopleResult.data ?? []) as Employee[]);
    if (meetingResult.error) setMessage('Gagal memuat riwayat rapat: ' + meetingResult.error.message);
    else setMeetings((meetingResult.data ?? []) as Meeting[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const activeMeeting = useMemo(() => meetings.find(m => m.status === 'Berlangsung'), [meetings]);
  const toggle = (email: string) => setSelected(current => current.includes(email) ? current.filter(v => v !== email) : [...current, email]);

  const startMeeting = async () => {
    if (!canManage || selected.length === 0 || activeMeeting) return;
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

  const deleteMeeting = async (meeting: Meeting) => {
    if (!canDeleteHistory || meeting.status !== 'Selesai') return;
    const attendeeCount = meeting.meeting_participants?.length ?? 0;
    const confirmed = window.confirm(`Hapus riwayat rapat \"${meeting.title}\" beserta ${attendeeCount} data peserta? Data billing rapat ini juga akan dikeluarkan dari perhitungan gaji. Tindakan ini tidak dapat dibatalkan.`);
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
    if (completed.length === 0) {
      setMessage('Belum ada riwayat rapat yang dapat dihapus.');
      return;
    }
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
    <div><h2 className="text-xl font-bold text-[#0B1C30]">Absensi Rapat</h2><p className="text-sm text-[#64748B]">Pilih peserta yang hadir, mulai rapat, lalu akhiri saat rapat selesai.</p></div>
    {message && <div role="status" className="p-3 rounded-xl bg-[#EAF1FF] text-[#17436B] text-sm">{message}</div>}
    {canManage && <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-4">
      <h3 className="font-semibold flex items-center gap-2"><Users className="w-5 h-5 text-[#005EA4]"/> Daftar Peserta Rapat</h3>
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
    <section className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E2E8F0] shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Riwayat Rapat</h3>
        {isAdmin && <button type="button" disabled={busy || loading || meetings.every(m=>m.status!=='Selesai')} onClick={()=>void deleteAllMeetingHistory()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"><Trash2 className="w-4 h-4"/>Hapus Semua Riwayat</button>}
      </div>
      {loading ? <p className="text-sm text-slate-500">Memuat riwayat…</p> : meetings.filter(m=>m.status==='Selesai').map(m => {
        const minutes=Number(m.duration_minutes)||elapsedMinutes(m.started_at,m.ended_at);
        const attendees=m.meeting_participants??[];
        return <article key={m.id} className="rounded-xl border border-[#E2E8F0] p-3 flex flex-col gap-2">
          <div className="flex justify-between gap-3"><strong className="text-sm">{m.title}</strong><span className="text-xs font-semibold text-[#006E1C]">Selesai</span></div>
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
