import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { Home, ArrowLeftRight, ChartNoAxesCombined, Users, Plus, X, LogOut, Wallet, TrendingUp, TrendingDown, ChevronRight, CalendarDays, LockKeyhole, Sparkles, Trash2, CheckCircle2, AlertCircle, LoaderCircle } from 'lucide-react';
import './style.css';

const supabase = createClient('https://piwipozugmttkpofdoxl.supabase.co', 'sb_publishable_qOHl64qXpfsrN9q-yim_9A_R1ifx8ve');
const moneyFormatter = new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});
const integerFormatter = new Intl.NumberFormat('id-ID');
const money = n => moneyFormatter.format(Number(n)||0);
const wibParts = () => Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
const today = () => {const p=wibParts();return `${p.year}-${p.month}-${p.day}`};
const monthKey = today().slice(0,7);

function App(){
 const [session,setSession]=useState(null),[authReady,setAuthReady]=useState(false),[dataReady,setDataReady]=useState(false),[household,setHousehold]=useState(null),[members,setMembers]=useState([]),[items,setItems]=useState([]),[tab,setTab]=useState('home'),[busy,setBusy]=useState(false),[authMode,setAuthMode]=useState('login'),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[authError,setAuthError]=useState(''),[invite,setInvite]=useState(''),[showAdd,setShowAdd]=useState(false),[deleteTarget,setDeleteTarget]=useState(null),[kind,setKind]=useState('expense'),[amount,setAmount]=useState(''),[category,setCategory]=useState('Makan'),[description,setDescription]=useState(''),[date,setDate]=useState(today()),[filterMonth,setFilterMonth]=useState(monthKey),[familyName,setFamilyName]=useState('Keluarga Arsya'),[notice,setNotice]=useState('');
 const user=session?.user;
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(timer)},[notice]);
 useEffect(()=>{
  let active=true;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,nextSession)=>{if(active){setSession(nextSession);setAuthReady(true)}});
  supabase.auth.getSession().then(({data,error})=>{if(!active)return;if(error)setAuthError(error.message);setSession(data.session);setAuthReady(true)}).catch(err=>{if(active){setAuthError(err.message||'Koneksi bermasalah');setAuthReady(true)}});
  return()=>{active=false;subscription.unsubscribe()};
 },[]);
 useEffect(()=>{if(user)load();else{setHousehold(null);setMembers([]);setItems([]);setDataReady(true)}},[user?.id]);
 async function load(){
  if(!user){setDataReady(true);return}
  setBusy(true);setDataReady(false);
  try{
   const {data:mem,error:memberError}=await supabase.from('household_members').select('household_id,display_name').eq('user_id',user.id).maybeSingle();
   if(memberError)throw memberError;
   if(!mem){setHousehold(null);setMembers([]);setItems([]);return}
   const [hRes,msRes,txRes]=await Promise.all([
    supabase.from('households').select('*').eq('id',mem.household_id).maybeSingle(),
    supabase.from('household_members').select('id,user_id,display_name').eq('household_id',mem.household_id),
    supabase.from('households').select('*').eq('id',mem.household_id).maybeSingle(),
    supabase.from('household_members').select('id,user_id,display_name').eq('household_id',mem.household_id)
   ]);
   if(hRes.error)throw hRes.error;if(msRes.error)throw msRes.error;
   // Ambil seluruh riwayat dalam halaman 1.000 baris agar tidak terpotong batas query.
   const allTransactions=[];const pageSize=1000;let from=0;
   while(true){
    const {data:page,error:txError}=await supabase.from('transactions').select('*').eq('household_id',mem.household_id).order('transaction_date',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:true}).range(from,from+pageSize-1);
    if(txError)throw txError;
    allTransactions.push(...(page||[]));
    if(!page||page.length<pageSize)break;
    from+=pageSize;
   }
   setHousehold(hRes.data);setMembers(msRes.data||[]);setItems(allTransactions);
  }catch(err){setNotice(err.message||'Gagal memuat data keluarga')}
  finally{setBusy(false);setDataReady(true)}
 }
 async function authenticate(e){e.preventDefault();if(busy)return;setBusy(true);setAuthError('');try{const fn=authMode==='login'?supabase.auth.signInWithPassword({email:email.trim(),password}):supabase.auth.signUp({email:email.trim(),password});const {error}=await fn;if(error)setAuthError(error.message);else if(authMode==='signup')setNotice('Akun dibuat. Cek email jika konfirmasi diminta.');else setNotice('Berhasil masuk');}catch(err){setAuthError(err.message||'Koneksi bermasalah. Coba lagi.')}finally{setBusy(false)}}
 async function createHousehold(){if(!user)return;setBusy(true);setNotice('');const {error}=await supabase.rpc('create_household_for_current_user',{p_name:familyName});if(error)setNotice(error.message);else{setNotice('Ruang keluarga berhasil dibuat!');await load()}setBusy(false)}
 async function joinHousehold(){setBusy(true);const {error}=await supabase.rpc('join_household_by_code',{p_code:invite.trim().toUpperCase()});if(error)setNotice(error.message);else{setNotice('Berhasil bergabung!');await load()}setBusy(false)}
 async function saveTx(e){
  e.preventDefault();if(!household||busy)return;
  const value=Number(amount);if(!value||value<1){setNotice('Masukkan nominal yang benar');return}
  const payload={household_id:household.id,created_by:user.id,type:kind,amount:value,category,description:description.trim(),transaction_date:date};
  const pendingId='pending-'+Date.now();
  const optimistic={...payload,id:pendingId,created_at:new Date().toISOString()};
  setItems(prev=>[optimistic,...prev].sort((a,b)=>(b.transaction_date||'').localeCompare(a.transaction_date||'')));
  setShowAdd(false);setAmount('');setDescription('');setBusy(true);setNotice('Menyimpan transaksi...');
  try{
   const {data,error}=await supabase.from('transactions').insert(payload).select().single();
   if(error)throw error;
   setItems(prev=>prev.map(item=>item.id===pendingId?data:item));
   setNotice('Transaksi berhasil disimpan');
  }catch(err){
   setItems(prev=>prev.filter(item=>item.id!==pendingId));
   setNotice(err.message||'Gagal menyimpan transaksi');
  }finally{setBusy(false)}
 }
 const removeTx=useCallback(transaction=>setDeleteTarget(transaction),[]);
 async function confirmRemoveTx(){if(!deleteTarget)return;setBusy(true);const {error}=await supabase.from('transactions').delete().eq('id',deleteTarget.id);if(error)setNotice(error.message);else{setItems(v=>v.filter(x=>x.id!==deleteTarget.id));setNotice('Transaksi berhasil dihapus')}setDeleteTarget(null);setBusy(false)}
 const monthItems=useMemo(()=>items.filter(x=>(x.transaction_date||'').startsWith(filterMonth)),[items,filterMonth]);
 const recentItems=useMemo(()=>items.slice(0,6),[items]);
 const totals=useMemo(()=>{const inc=monthItems.filter(x=>x.type==='income').reduce((a,x)=>a+Number(x.amount),0),exp=monthItems.filter(x=>x.type==='expense').reduce((a,x)=>a+Number(x.amount),0);return {inc,exp,net:inc-exp}},[monthItems]);
 const expenseCats=['Makan','Belanja','Transportasi','Tagihan','Kesehatan','Pendidikan','Rumah','Hiburan','Lainnya'];
 const incomeCats=['Gaji','Usaha','Bonus','Investasi','Hadiah','Penjualan','Lainnya'];
 const cats=kind==='income'?incomeCats:expenseCats;
 if(!authReady||(session&&!dataReady))return <main className="boot-shell"><div className="brand"><div className="brand-icon"><Wallet/></div><span>DOMPET <b>ARSYA</b></span></div><span className="boot-spinner"/><p>Menyiapkan dompet keluarga...</p></main>;
 if(!session)return <main className="auth-shell"><div className="brand"><div className="brand-icon"><Wallet/></div><span>DOMPET <b>ARSYA</b></span></div><section className="auth-card"><div className="eyebrow"><Sparkles size={14}/> FINANCE, TOGETHER</div><h1>{authMode==='login'?'Selamat datang':'Buat akun'}</h1><p className="muted">Catat keuangan keluarga, lebih rapi setiap hari.</p><form onSubmit={authenticate}><label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="nama@email.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength="6" required placeholder="Minimal 6 karakter"/></label>{authError&&<p className="error">{authError}</p>}<button className="primary full" disabled={busy}>{busy?<><span className="button-spinner"/>Memproses...</>:authMode==='login'?'Masuk':'Daftar'}</button></form><button className="link-btn" onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'Belum punya akun? Daftar':'Sudah punya akun? Masuk'}</button></section><p className="auth-foot">Privat untuk keluarga Arsya · Aman dengan akun masing-masing</p></main>;
 if(!household)return <main className="auth-shell"><div className="brand"><div className="brand-icon"><Wallet/></div><span>DOMPET <b>ARSYA</b></span></div><section className="auth-card"><div className="eyebrow">LANGKAH BERIKUTNYA</div><h1>Ruang keluarga</h1><p className="muted">Buat ruang baru atau gabung dengan kode dari pasangan.</p><label>Nama keluarga<input value={familyName} onChange={e=>setFamilyName(e.target.value)}/></label><button className="primary full" onClick={createHousehold} disabled={busy}>Buat ruang keluarga</button><div className="or">ATAU GABUNG</div><label>Kode undangan<input value={invite} onChange={e=>setInvite(e.target.value.toUpperCase())} placeholder="8 karakter" maxLength="8"/></label><button className="secondary full" onClick={joinHousehold} disabled={busy||invite.length<6}>Gabung keluarga</button>{notice&&<p className="notice">{notice}</p>}<button className="link-btn" onClick={()=>supabase.auth.signOut()}>Keluar akun</button></section></main>;
 return <div className="app"><header className="topbar"><div className="brand small"><div className="brand-icon"><Wallet size={18}/></div><span>DOMPET <b>ARSYA</b></span></div><button className="avatar" onClick={()=>setTab('family')}>{(user.email||'A')[0].toUpperCase()}</button></header><main className="content tab-transition" key={tab}>
 {tab==='home'&&<><div className="greeting"><div><div className="eyebrow">RINGKASAN KELUARGA</div><h1>Halo, {user.email?.split('@')[0]} 👋</h1><p className="muted">Ini kondisi dompet keluarga bulan ini.</p></div><div className="date-chip"><CalendarDays size={15}/>{new Date().toLocaleDateString('id-ID',{month:'short',year:'numeric',timeZone:'Asia/Jakarta'})}</div></div><section className="balance-card"><div className="balance-top"><span>Total saldo bulan ini</span><span className="live-dot">● TERKINI</span></div><h2>{money(totals.net)}</h2><div className="balance-bottom"><span><TrendingUp size={15}/> Pemasukan {money(totals.inc)}</span><span><TrendingDown size={15}/> Pengeluaran {money(totals.exp)}</span></div></section><div className="section-head"><h2>Aktivitas terbaru</h2><button onClick={()=>setTab('transactions')}>Lihat semua <ChevronRight size={15}/></button></div><div className="tx-list"><TransactionList items={recentItems} onDelete={removeTx}/></div></>}
 {tab==='transactions'&&<><div className="page-title"><div className="eyebrow">CATATAN HARIAN</div><h1>Transaksi</h1><p className="muted">Semua pemasukan dan pengeluaran keluarga.</p></div><div className="month-picker"><CalendarDays size={16}/><input type="month" value={filterMonth} onChange={e=>setFilterMonth(e.target.value)}/></div><div className="mini-stats"><div><small>Masuk</small><b className="green">{money(totals.inc)}</b></div><div><small>Keluar</small><b className="red">{money(totals.exp)}</b></div></div><div className="tx-list"><TransactionList items={monthItems} onDelete={removeTx}/></div></>}
 {tab==='report'&&<><div className="page-title"><div className="eyebrow">INSIGHT KEUANGAN</div><h1>Laporan</h1><p className="muted">Pantau arus uang keluarga.</p></div><div className="month-picker"><CalendarDays size={16}/><input type="month" value={filterMonth} onChange={e=>setFilterMonth(e.target.value)}/></div><section className="report-card"><small>Selisih pemasukan - pengeluaran</small><h2>{money(totals.net)}</h2><div className="bar"><i style={{width:(totals.inc+totals.exp?totals.inc/(totals.inc+totals.exp)*100:0)+'%'}}/></div><div className="report-legend"><span className="green">● Pemasukan {money(totals.inc)}</span><span className="red">● Pengeluaran {money(totals.exp)}</span></div></section><h3 className="subheading">Pengeluaran per kategori</h3>{Object.entries(monthItems.filter(x=>x.type==='expense').reduce((a,x)=>(a[x.category]=(a[x.category]||0)+Number(x.amount),a),{})).sort((a,b)=>b[1]-a[1]).map(([c,v])=><div className="category-row"><span>{c}</span><b>{money(v)}</b></div>)}</>}
 {tab==='family'&&<><div className="page-title"><div className="eyebrow">RUANG BERSAMA</div><h1>Keluarga</h1><p className="muted">Kelola akses keuangan bersama.</p></div><section className="family-card"><div className="family-symbol"><Users/></div><h2>{household.name}</h2><p className="muted">Kode undangan pasangan</p><div className="invite-code">{household.invite_code||'—'}</div><button className="secondary full" onClick={()=>navigator.clipboard?.writeText(household.invite_code||'')}>Salin kode undangan</button></section><h3 className="subheading">Anggota keluarga</h3>{members.map(m=><div className="member"><div className="member-avatar">{(m.display_name||'A')[0].toUpperCase()}</div><div><b>{m.display_name||'Anggota'}</b><small>{m.user_id===user.id?'Akun kamu':'Anggota keluarga'}</small></div></div>)}<button className="logout" onClick={()=>supabase.auth.signOut()}><LogOut size={17}/> Keluar akun</button></>}
 </main><button className="fab" onClick={()=>{if(navigator.vibrate)navigator.vibrate(10);setShowAdd(true)}}><Plus/></button><nav className="dock"><DockItem active={tab==='home'} onClick={()=>setTab('home')} icon={<Home/>} label="Beranda"/><DockItem active={tab==='transactions'} onClick={()=>setTab('transactions')} icon={<ArrowLeftRight/>} label="Transaksi"/><DockItem active={tab==='report'} onClick={()=>setTab('report')} icon={<ChartNoAxesCombined/>} label="Laporan"/><DockItem active={tab==='family'} onClick={()=>setTab('family')} icon={<Users/>} label="Keluarga"/></nav>{showAdd&&<div className="modal-backdrop" onClick={()=>setShowAdd(false)}><section className="modal" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">CATAT TRANSAKSI</div><h2>Tambah transaksi</h2></div><button className="close" onClick={()=>setShowAdd(false)}><X/></button></div><div className="segmented"><button className={kind==='expense'?'selected':''} onClick={()=>{setKind('expense');setCategory('Makan')}}>Pengeluaran</button><button className={kind==='income'?'selected':''} onClick={()=>{setKind('income');setCategory('Gaji')}}>Pemasukan</button></div><form onSubmit={saveTx}><label>Nominal (Rp)<input type="text" inputMode="numeric" value={amount?integerFormatter.format(Number(amount)):''} onChange={e=>setAmount(e.target.value.replace(/[^0-9]/g,''))} required placeholder="0" autoComplete="off"/></label><label>Kategori<select value={category} onChange={e=>setCategory(e.target.value)}>{cats.map(c=><option>{c}</option>)}</select></label><label>Keterangan<input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Contoh: belanja bulanan"/></label><label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="primary full" disabled={busy}>{busy?<><span className="button-spinner"/>Menyimpan...</>:'Simpan transaksi'}</button></form></section></div>}{deleteTarget&&<div className="modal-backdrop confirm-backdrop" onClick={()=>setDeleteTarget(null)}><section className="confirm-modal" onClick={e=>e.stopPropagation()}><div className="confirm-icon"><Trash2 size={25}/></div><div className="confirm-eyebrow">KONFIRMASI HAPUS</div><h2>Hapus transaksi?</h2><p>Transaksi ini akan dihapus permanen dari catatan keluarga.</p><div className="confirm-summary"><span>{deleteTarget.category||'Transaksi'}</span><b>{money(deleteTarget.amount||0)}</b></div><div className="confirm-actions"><button className="cancel-delete" onClick={()=>setDeleteTarget(null)} disabled={busy}>Batal</button><button className="danger-delete" onClick={confirmRemoveTx} disabled={busy}>{busy?'Menghapus...':'Ya, hapus'}</button></div></section></div>}{notice&&<div className={'toast '+(notice.toLowerCase().includes('berhasil')?'toast-success':notice.toLowerCase().includes('menyimpan')?'toast-loading':'toast-error')} onClick={()=>setNotice('')}><span className="toast-icon">{notice.toLowerCase().includes('berhasil')?<CheckCircle2 size={19}/>:notice.toLowerCase().includes('menyimpan')?<LoaderCircle className="toast-spinner" size={19}/>:<AlertCircle size={19}/>}</span><span>{notice}</span></div>}</div>;
}
const TransactionList=memo(function TransactionList({items,onDelete}){return <div className="tx-list">{items.map(x=><Transaction key={x.id} x={x} onDelete={onDelete}/>)}{!items.length&&<Empty/>}</div>});
const Transaction=memo(function Transaction({x,onDelete}){return <div className="tx"><div className={'tx-icon '+x.type}>{x.type==='income'?<TrendingUp size={18}/>:<TrendingDown size={18}/>}</div><div className="tx-info"><b>{x.category}</b><small>{x.description||'Tanpa keterangan'} · {new Date(x.transaction_date+'T00:00:00+07:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',timeZone:'Asia/Jakarta'})}</small></div><div className="tx-value"><b className={x.type==='income'?'green':'red'}>{x.type==='income'?'+':'−'}{money(x.amount)}</b><button onClick={()=>onDelete(x)}>Hapus</button></div></div>});
function DockItem({active,onClick,icon,label}){return <button className={'dock-item '+(active?'active':'')} onClick={()=>{if(navigator.vibrate)navigator.vibrate(8);onClick()}}>{icon}<span>{label}</span></button>}
function Empty(){return <div className="empty"><div className="empty-icon"><Wallet/></div><b>Belum ada transaksi</b><span>Mulai catat pemasukan atau pengeluaran.</span></div>}
if ('serviceWorker' in navigator) { window.addEventListener('load', () => navigator.serviceWorker.register('/Dompet-Arsya/service-worker.js', {scope:'/Dompet-Arsya/'}).catch(error => console.error('Service worker registration failed', error))); }
createRoot(document.getElementById('root')).render(<App/>);
