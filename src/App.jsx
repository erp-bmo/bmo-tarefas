import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from './supabase.js'
import SopView from './SopView.jsx'

// ─── Constants ───────────────────────────────────────────────
const TEAM_COLORS = {
  'Squad Palermo': '#5B3FA0', 'Gerentes de Contas': '#8A4500', 'Interno BMO': '#5A584F',
  'Clínica Rached': '#C0392B', 'Clínica Suzuki': '#4A3FA0', 'EndoDerma': '#1A6B4A',
  'Instituto Leonardo Junqueira': '#0B57D0', 'Loureiro Clinic': '#6D4C41', 'Luiz Felipe': '#00796B',
  'Clínica Calvet': '#8A5A00', 'Injecta MedInfuse': '#1A4D8F', 'Natalia Dyna': '#7B1FA2',
  'Evidence': '#1565C0', 'Duo Una': '#2E7D32', 'Leandro Barreto': '#8A2060',
  'Instituto K.D.': '#3949AB', 'Marina Alves': '#D84315', 'Mais Saúde': '#00838F',
  'Instituto Essencia': '#558B2F', 'Prevnner Clínica Médica': '#1A4D8F',
  'Gustavo Kobayashi': '#6D4C41',
  'Amanda Quadrado Dermatologia': '#AD1457', 'Centro Oeste Serviços Médicos': '#00695C',
  'Clínica Keola. Amanda Lino Teixeira': '#6A1B9A', 'Gabriella Amorim': '#C2185B', 'Clínica Regen': '#2E7D32',
  'Rebeca Pinheiro': '#BF360C', 'Eliana Medeiros': '#8E24AA', 'Transformare': '#00897B', 'Instituto Humani': '#5D4037',
}
const TEAM_EMOJIS = {
  'Squad Palermo': '🏟️', 'Gerentes de Contas': '👥', 'Interno BMO': '🏢',
  'Clínica Rached': '🏥', 'Clínica Suzuki': '🏥', 'EndoDerma': '✨',
  'Instituto Leonardo Junqueira': '🔬', 'Loureiro Clinic': '🩺', 'Luiz Felipe': '👨‍⚕️',
  'Clínica Calvet': '🩺', 'Injecta MedInfuse': '💉', 'Natalia Dyna': '🌸',
  'Evidence': '🏥', 'Duo Una': '🏥', 'Leandro Barreto': '👨‍⚕️',
  'Instituto K.D.': '🏥', 'Marina Alves': '👩‍⚕️', 'Mais Saúde': '❤️',
  'Instituto Essencia': '🌿', 'Prevnner Clínica Médica': '🏥', 'Gustavo Kobayashi': '🦷',
  'Amanda Quadrado Dermatologia': '✨', 'Centro Oeste Serviços Médicos': '🏥', 'Clínica Keola. Amanda Lino Teixeira': '🩺',
  'Gabriella Amorim': '👩‍⚕️', 'Clínica Regen': '🌱', 'Rebeca Pinheiro': '👩‍⚕️', 'Eliana Medeiros': '👩‍⚕️',
  'Transformare': '🔄', 'Instituto Humani': '🔬',
}
const STATUS_LABEL = { pendente: 'Pendente', andamento: 'Em andamento', concluido: 'Concluída', bloqueado: 'Bloqueada' }
const STATUS_EMOJI = { pendente: '🔲', andamento: '🔄', concluido: '✅', bloqueado: '🚫' }

// Reserva: usada só se bmo_clientes não responder. A carteira oficial vem do banco.
const ALL_CLIENTS = [
  { key: 'EndoDerma', color: '#1A6B4A' }, { key: 'Amanda Quadrado Dermatologia', color: '#AD1457' },
  { key: 'Centro Oeste Serviços Médicos', color: '#00695C' }, { key: 'Clínica Keola. Amanda Lino Teixeira', color: '#6A1B9A' },
  { key: 'Gabriella Amorim', color: '#C2185B' }, { key: 'Natalia Dyna', color: '#7B1FA2' },
  { key: 'Instituto K.D.', color: '#3949AB' }, { key: 'Marina Alves', color: '#D84315' },
  { key: 'Clínica Regen', color: '#2E7D32' }, { key: 'Injecta MedInfuse', color: '#1A4D8F' },
  { key: 'Rebeca Pinheiro', color: '#BF360C' }, { key: 'Instituto Leonardo Junqueira', color: '#0B57D0' },
  { key: 'Instituto Essencia', color: '#558B2F' }, { key: 'Eliana Medeiros', color: '#8E24AA' },
  { key: 'Transformare', color: '#00897B' }, { key: 'Prevnner Clínica Médica', color: '#1565C0' },
  { key: 'Instituto Humani', color: '#5D4037' }, { key: 'Mais Saúde', color: '#00838F' },
  { key: 'Loureiro Clinic', color: '#6D4C41' }, { key: 'Clínica Suzuki', color: '#4A3FA0' },
  { key: 'Duo Una', color: '#2E7D32' },
]

const PALETTE = ['#1A4D8F','#1A6B4A','#8A5A00','#5B3FA0','#C0392B','#00838F','#6D4C41','#AD1457','#3949AB','#558B2F']
const colorFor = name => TEAM_COLORS[name] || PALETTE[[...(name||'')].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTE.length]
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
// nome ou grafia normalizada → nome oficial do cliente (preenchido ao carregar bmo_clientes)
let CLIENT_INDEX = {}
let CLIENT_IDS = {}     // nome oficial → id em bmo_clientes
const canonical = name => CLIENT_INDEX[norm(name)] || name
const sameClient = (a, b) => !!a && !!b && canonical(a) === canonical(b)
const toClients = rows => rows.filter(r => r.segmento !== 'Churn').map(r => ({ ...r, key: r.nome, color: colorFor(r.nome) }))
let CLIENT_NAMES = {}  // id em bmo_clientes → nome oficial

// Data da reunião: meeting_date (ISO) → DD/MM/AAAA no date_label → created_at
function meetingDate(m) {
  if (m.meeting_date) return new Date(`${m.meeting_date}T00:00:00`)
  const mt = (m.date_label || '').match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (mt) return new Date(`${mt[3]}-${mt[2]}-${mt[1]}T00:00:00`)
  return m.created_at ? new Date(m.created_at) : new Date(0)
}
function fmtDate(d) {
  if (!d || isNaN(d) || d.getTime() === 0) return '—'
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
function meetingDateLabel(m) {
  return m.meeting_date ? fmtDate(meetingDate(m)) : ((m.date_label || '').split('—')[0].trim() || fmtDate(meetingDate(m)))
}
// Cliente da reunião: cadastro (cliente_id) → nome canônico da equipe/cliente (team)
const meetingClient = m => (m.cliente_id && CLIENT_NAMES[m.cliente_id]) || canonical(m.team) || 'Sem cliente'

function countByStatus(list) {
  const c = { pendente: 0, andamento: 0, concluido: 0, bloqueado: 0 }
  list.forEach(t => { if (c[t.status] !== undefined) c[t.status]++ })
  return c
}

// ─── StatusCounts ─────────────────────────────────────────────
const STATUS_ORDER = ['pendente', 'andamento', 'concluido', 'bloqueado']
function StatusCounts({ counts, compact }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {STATUS_ORDER.map(s => (
        <span key={s} title={STATUS_LABEL[s]} style={{
          ...STATUS_STYLES[s], fontSize: 11, fontWeight: 500, padding: compact ? '1px 7px' : '2px 9px',
          borderRadius: 20, whiteSpace: 'nowrap', opacity: counts[s] ? 1 : .45,
        }}>
          {STATUS_EMOJI[s]} {counts[s]}{compact ? '' : ` ${STATUS_LABEL[s].toLowerCase()}`}
        </span>
      ))}
    </div>
  )
}

// ─── Utils ────────────────────────────────────────────────────
function getWeekRange() {
  const now = new Date()
  const day = now.getDay()
  const mon = new Date(now); mon.setDate(now.getDate() - (day === 0 ? 6 : day - 1))
  const sun = new Date(mon); sun.setDate(mon.getDate() + 6)
  const fmt = d => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
  return { start: fmt(mon), end: fmt(sun), label: `${fmt(mon)} a ${fmt(sun)}` }
}

function copyText(text) {
  if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).catch(() => fallback(text)) }
  else fallback(text)
}
function fallback(text) {
  const ta = document.createElement('textarea'); ta.value = text
  ta.style.cssText = 'position:fixed;top:-9999px;opacity:0'
  document.body.appendChild(ta); ta.select()
  try { document.execCommand('copy') } catch(e) {}
  document.body.removeChild(ta)
}

// ─── Toast ────────────────────────────────────────────────────
function Toast({ message, onHide }) {
  useEffect(() => { const t = setTimeout(onHide, 2200); return () => clearTimeout(t) }, [message])
  return <div style={{ position:'fixed', bottom:24, right:24, background:'#1A1917', color:'#fff', padding:'10px 18px', borderRadius:8, fontSize:13, fontWeight:500, zIndex:999, animation:'fadeIn .15s ease' }}>{message}</div>
}

// ─── StatusSelect ─────────────────────────────────────────────
const STATUS_STYLES = { pendente:{background:'#EEECE6',color:'#5A584F'}, andamento:{background:'#EAF1FA',color:'#1A4D8F'}, concluido:{background:'#E6F4EE',color:'#1A6B4A'}, bloqueado:{background:'#FDEAEA',color:'#8A2020'} }
function StatusSelect({ value, onChange }) {
  return <select value={value} onChange={e => onChange(e.target.value)} style={{ ...STATUS_STYLES[value], border:'1px solid transparent', borderRadius:20, padding:'3px 8px', fontSize:11, fontWeight:500, cursor:'pointer', appearance:'none', minWidth:96, textAlign:'center' }}>
    {Object.entries(STATUS_LABEL).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
  </select>
}

// ─── EditableCell ─────────────────────────────────────────────
function EditableCell({ value, onChange }) {
  const [local, setLocal] = useState(value)
  useEffect(() => setLocal(value), [value])
  return <input value={local} onChange={e => setLocal(e.target.value)} onBlur={() => { if (local !== value) onChange(local) }}
    style={{ fontSize:12, border:'1px solid transparent', borderRadius:5, padding:'3px 6px', background:'transparent', width:'100%', color:'var(--text)' }}
    onFocus={e => { e.target.style.borderColor='var(--accent)'; e.target.style.background='#fff' }}
    onBlur2={e => { e.target.style.borderColor='transparent'; e.target.style.background='transparent' }} />
}

// ─── CopyModal ────────────────────────────────────────────────
function CopyModal({ meetings, tasks, clientFilter, statusFilter, onClose, onToast }) {
  const [fmt, setFmt] = useState('whatsapp')
  const getFiltered = () => meetings.filter(m => clientFilter==='all'||sameClient(m.team, clientFilter)||(m.has_cliente&&tasks.some(t=>t.meeting_id===m.id&&sameClient(t.cliente, clientFilter))))
    .map(m=>({...m,tasks:tasks.filter(t=>t.meeting_id===m.id&&t.status!=='bloqueado'&&(statusFilter==='all'||t.status===statusFilter)&&(clientFilter==='all'||sameClient(m.team, clientFilter)||(m.has_cliente&&sameClient(t.cliente, clientFilter))))}))
    .filter(m=>m.tasks.length>0)
  const buildWhatsApp=()=>{const label=clientFilter!=='all'?` · ${clientFilter}`:'';let lines=[`*📋 Tarefas BMO Gestão${label}*\n_${new Date().toLocaleDateString('pt-BR')}_\n`];getFiltered().forEach(m=>{lines.push(`*${m.title}*`);m.tasks.forEach(t=>{lines.push(`${STATUS_EMOJI[t.status]||'🔲'} ${t.description}`);lines.push(`   👤 ${t.resp}${t.prazo_fixed?` _(${t.prazo_fixed})_`:t.prazo?` _(${t.prazo})_`:''}`)});lines.push('')});return lines.join('\n').trim()}
  const buildChecklist=()=>{const mark={pendente:'[ ]',andamento:'[~]',concluido:'[x]',bloqueado:'[!]'};let lines=['TAREFAS — BMO Gestão','─'.repeat(48),''];getFiltered().forEach(m=>{lines.push(`## ${m.title} · ${m.date_label}`);m.tasks.forEach(t=>{lines.push(`${mark[t.status]||'[ ]'} ${t.description}`);lines.push(`    Resp: ${t.resp} | Prazo: ${t.prazo_fixed||t.prazo||'—'}`)});lines.push('')});return lines.join('\n').trim()}
  const buildMarkdown=()=>{let lines=['# Tarefas — BMO Gestão',''];getFiltered().forEach(m=>{lines.push(`### ${m.title} · ${m.date_label}`);lines.push('| Tarefa | Responsável | Prazo | Status |');lines.push('|--------|-------------|-------|--------|');m.tasks.forEach(t=>{lines.push(`| ${t.description} | ${t.resp} | ${t.prazo_fixed||t.prazo||'—'} | ${STATUS_LABEL[t.status]} |`)});lines.push('')});return lines.join('\n').trim()}
  const build=()=>fmt==='whatsapp'?buildWhatsApp():fmt==='checklist'?buildChecklist():buildMarkdown()
  const preview=build().slice(0,400)
  const handleCopy=()=>{copyText(build());onClose();onToast({whatsapp:'Copiado em formato WhatsApp ✓',checklist:'Copiado em formato lista ✓',table:'Copiado em formato Markdown ✓'}[fmt])}
  return <div onClick={e=>e.target===e.currentTarget&&onClose()} style={{position:'fixed',inset:0,background:'rgba(0,0,0,.35)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:300}}>
    <div style={{background:'#fff',borderRadius:8,border:'1px solid var(--border)',width:420,maxWidth:'92vw',padding:24,boxShadow:'0 8px 32px rgba(0,0,0,.12)'}}>
      <h3 style={{fontSize:15,fontWeight:600,marginBottom:4}}>Copiar tarefas</h3>
      <p style={{fontSize:13,color:'var(--text-muted)',marginBottom:18}}>Escolha o formato de saída.</p>
      {[{id:'whatsapp',label:'📋 WhatsApp / mensagem',desc:'Emojis de status, agrupado por reunião.'},{id:'checklist',label:'✅ Lista de tarefas (Notion / e-mail)',desc:'Caixas [ ] sem formatação especial.'},{id:'table',label:'📊 Tabela Markdown',desc:'Compatível com Notion, GitHub, Confluence.'}].map(opt=>(
        <label key={opt.id} onClick={()=>setFmt(opt.id)} style={{display:'flex',gap:12,border:`1px solid ${fmt===opt.id?'var(--accent)':'var(--border)'}`,borderRadius:8,padding:'10px 14px',cursor:'pointer',background:fmt===opt.id?'var(--accent-soft)':'transparent',marginBottom:8}}>
          <input type="radio" readOnly checked={fmt===opt.id} style={{marginTop:2,accentColor:'var(--accent)'}}/>
          <div><div style={{fontSize:13,fontWeight:500}}>{opt.label}</div><div style={{fontSize:12,color:'var(--text-muted)'}}>{opt.desc}</div></div>
        </label>
      ))}
      <div style={{background:'var(--bg)',border:'1px solid var(--border)',borderRadius:5,padding:'10px 14px',fontSize:12,fontFamily:'monospace',color:'var(--text-muted)',whiteSpace:'pre-wrap',maxHeight:120,overflow:'auto',marginBottom:18,lineHeight:1.6}}>{preview}{build().length>400?'\n...':''}</div>
      <div style={{display:'flex',justifyContent:'flex-end',gap:8}}>
        <button onClick={onClose} style={{padding:'7px 14px',borderRadius:5,border:'1px solid var(--border-strong)',background:'#fff',fontSize:13,cursor:'pointer'}}>Cancelar</button>
        <button onClick={handleCopy} style={{padding:'7px 14px',borderRadius:5,border:'none',background:'var(--accent)',color:'#fff',fontSize:13,fontWeight:500,cursor:'pointer'}}>Copiar</button>
      </div>
    </div>
  </div>
}

// ─── Report View ──────────────────────────────────────────────
function ReportView({ clients, meetings, tasks, onToast }) {
  const [selectedClient, setSelectedClient] = useState(null)
  const [generating, setGenerating] = useState(false)
  const [reportText, setReportText] = useState('')
  const [reportClient, setReportClient] = useState(null)
  const [lastReport, setLastReport] = useState(null)
  const [loadingLastReport, setLoadingLastReport] = useState(false)
  const [showLastReport, setShowLastReport] = useState(false)
  const [showAddReport, setShowAddReport] = useState(false)
  const [newReportText, setNewReportText] = useState('')
  const [savingReport, setSavingReport] = useState(false)
  const [agenda, setAgenda] = useState([])
  const week = getWeekRange()

  // Próximas reuniões por cliente (bmo_agenda, alimentada pelo Google Agenda)
  useEffect(() => {
    supabase.from('bmo_agenda').select('*').gte('inicio', new Date().toISOString()).order('inicio')
      .then(({ data }) => { if (data) setAgenda(data) })
  }, [])

  const loadLastReport = async (clientKey) => {
    setLoadingLastReport(true)
    const { data } = await supabase
      .from('bmo_reports')
      .select('*')
      .eq('client', clientKey)
      .order('created_at', { ascending: false })
      .limit(1)
    setLastReport(data?.[0] || null)
    setLoadingLastReport(false)
  }

  const saveReport = async (clientKey) => {
    if (!newReportText.trim()) { onToast('Cole o texto do report antes de salvar'); return }
    setSavingReport(true)
    const id = `report-${clientKey.toLowerCase().replace(/\s+/g,'-')}-${Date.now()}`
    const { error } = await supabase.from('bmo_reports').insert({
      id,
      client: clientKey,
      week_label: week.label,
      report_text: newReportText.trim()
    })
    if (error) { onToast('Erro ao salvar report'); setSavingReport(false); return }
    setLastReport({ id, client: clientKey, week_label: week.label, report_text: newReportText.trim() })
    setNewReportText('')
    setShowAddReport(false)
    setSavingReport(false)
    onToast('Report de referência salvo ✓')
  }

  // ── Premissas do report (POP Tarefas / E11-T03) ──
  // • Escopo: só reuniões vinculadas ao cadastro (atas da BMO Intelligence); legado fica fora
  // • Realizadas: concluídas nos últimos 7 dias pela DATA DE CONCLUSÃO (concluido_em)
  // • Em andamento: em andamento + pendentes de responsabilidade BMO
  // • Alinhamentos importantes: pendências do cliente + próxima reunião na agenda
  // • Bloqueadas: nunca aparecem
  const BMO_RESP = /\b(felipe|juliano|darlan|gabriel|bmo|analista)\b/i
  const AMBIGUO = /a confirmar|^equipe\b|executor/i
  const isClientResp = (resp) => !!resp && !BMO_RESP.test(resp) && !AMBIGUO.test(resp)

  const clientMeetings = (clientKey) => meetings.filter(m => m.cliente_id && sameClient(meetingClient(m), clientKey))

  const getClientTasks = (clientKey) => {
    const result = { concluidas: [], andamento: [], pendentes: [], cliente: [], proxima: null }
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    sevenDaysAgo.setHours(0, 0, 0, 0)
    const ids = new Set(clientMeetings(clientKey).map(m => m.id))
    tasks.filter(t => ids.has(t.meeting_id) && t.status !== 'bloqueado').forEach(t => {
      if (t.status === 'concluido') {
        const fim = new Date(t.concluido_em || t.updated_at || 0)
        if (fim >= sevenDaysAgo) result.concluidas.push(t)
      } else if (isClientResp(t.resp)) {
        result.cliente.push(t)
      } else if (t.status === 'andamento') {
        result.andamento.push(t)
      } else if (t.status === 'pendente') {
        result.pendentes.push(t)
      }
    })
    const prio = t => (t.prioridade === 'P1' ? 0 : t.prioridade === 'P2' ? 1 : 2)
    result.pendentes.sort((a, b) => prio(a) - prio(b))
    result.proxima = agenda.find(e => sameClient(CLIENT_NAMES[e.cliente_id] || '', clientKey)) || null
    return result
  }

  const clientsWithTasks = clients.filter(c => {
    const ct = getClientTasks(c.key)
    return ct.concluidas.length + ct.andamento.length + ct.pendentes.length + ct.cliente.length > 0
  })

  const fmtReuniao = (e) => {
    const d = new Date(e.inicio)
    const dia = d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    const pauta = (e.titulo.split('<>')[1] || '').trim()
    return `${dia}, às ${hora}${pauta ? ` — ${pauta}` : ''}${e.a_confirmar ? ' _(a confirmar)_' : ''}`
  }

  const generateReport = (clientKey) => {
    setGenerating(true)
    setSelectedClient(clientKey)
    setReportText('')
    setReportClient(clientKey)
    setShowLastReport(false)
    setShowAddReport(false)
    loadLastReport(clientKey)

    const ct = getClientTasks(clientKey)
    const w = getWeekRange()
    const fmtPrazo = v => { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : v }
    const prazoTxt = t => (t.prazo_fixed || t.prazo) ? ` _(até ${fmtPrazo(t.prazo_fixed || t.prazo)})_` : ''

    // ── Seção 1: Atividades realizadas (concluídas nos últimos 7 dias) ──
    const secRealizadas = ct.concluidas.length
      ? ct.concluidas.map(t => `• ${t.description};`).join('\n')
      : '• Nenhuma atividade concluída na última semana.'

    // ── Seção 2: Em andamento (em andamento + pendentes da BMO) ──
    const abertas = [...ct.andamento, ...ct.pendentes]
    const secAndamento = abertas.length
      ? abertas.map(t => `• ${t.description}${prazoTxt(t)}${t.status === 'andamento' ? ' 🔄' : ''};`).join('\n')
      : '• Nenhuma atividade em aberto no momento.'

    // ── Seção 3: Alinhamentos importantes (pendências do cliente + próxima reunião) ──
    const alinh = []
    if (ct.cliente.length) {
      alinh.push('Pendências com vocês:')
      ct.cliente.forEach(t => alinh.push(`• ${t.description} — ${t.resp}${prazoTxt(t)};`))
    }
    if (ct.proxima) {
      if (alinh.length) alinh.push('')
      alinh.push(`📅 Próxima reunião: ${fmtReuniao(ct.proxima)}`)
    }
    const secAlinhamentos = alinh.length ? alinh.join('\n') : '• Seguimos à disposição para quaisquer dúvidas ou alinhamentos necessários.'

    const report = `Bom dia, pessoal! Tudo bem?
Segue o nosso *report semanal* referente à semana de ${w.label}, com o resumo das atividades realizadas e os próximos passos do projeto:

*✅ Atividades realizadas – última semana*
${secRealizadas}

*🔄 Em andamento – esta semana*
${secAndamento}

*🗓️ Alinhamentos importantes*
${secAlinhamentos}

Caso tenham qualquer dúvida, estaremos à disposição!`

    setTimeout(() => {
      setReportText(report)
      setGenerating(false)
    }, 400)
  }

  const handleCopyReport = () => {
    copyText(reportText)
    onToast('Report copiado ✓')
  }

  return (
    <div style={{ display: 'flex', gap: 24, height: '100%' }}>
      {/* Client list */}
      <div style={{ width: 260, flexShrink: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 12 }}>
          Clientes — {clientsWithTasks.length} com tarefas
        </div>
        {clientsWithTasks.map(({ key, color }) => {
          const ct = getClientTasks(key)
          const total = ct.concluidas.length + ct.andamento.length + ct.pendentes.length + ct.cliente.length
          const isSelected = selectedClient === key
          return (
            <div key={key} onClick={() => generateReport(key)} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px', borderRadius: 8, cursor: 'pointer', marginBottom: 6,
              border: `1px solid ${isSelected ? color : 'var(--border)'}`,
              background: isSelected ? color + '11' : '#fff',
              transition: 'all .15s'
            }}>
              <div style={{ width: 28, height: 28, borderRadius: 6, background: color + '22', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, flexShrink: 0 }}>
                {TEAM_EMOJIS[key] || '🏥'}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{key}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>
                  {ct.concluidas.length > 0 && <span style={{ color: '#1A6B4A', marginRight: 6 }}>✅ {ct.concluidas.length}</span>}
                  {ct.andamento.length > 0 && <span style={{ color: '#1A4D8F', marginRight: 6 }}>🔄 {ct.andamento.length}</span>}
                  {ct.pendentes.length > 0 && <span style={{ color: '#6B6860', marginRight: 6 }}>🔲 {ct.pendentes.length}</span>}
                  {ct.cliente.length > 0 && <span style={{ color: '#8A5A00' }} title="Pendências do cliente">⏳ {ct.cliente.length}</span>}
                </div>
              </div>
              <div style={{ flexShrink: 0 }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2">
                  <path d="M5 3l14 9-14 9V3z"/>
                </svg>
              </div>
            </div>
          )
        })}
      </div>

      {/* Report panel */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {!selectedClient && !generating && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 400, color: 'var(--text-muted)', textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>📋</div>
            <div style={{ fontSize: 15, fontWeight: 500, color: 'var(--text)', marginBottom: 8 }}>Selecione um cliente para gerar o report</div>
            <div style={{ fontSize: 13 }}>O report semanal será gerado automaticamente com base nas tarefas cadastradas.</div>
          </div>
        )}

        {generating && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 400, color: 'var(--text-muted)' }}>
            <div style={{ fontSize: 32, animation: 'spin 1s linear infinite', display: 'inline-block', marginBottom: 16 }}>⟳</div>
            <div style={{ fontSize: 14, color: 'var(--text)' }}>Gerando report para {selectedClient}...</div>
            <div style={{ fontSize: 12, marginTop: 6 }}>A IA está analisando as tarefas e formatando o report</div>
          </div>
        )}

        {reportText && !generating && (
          <div>
            {/* ── Último report enviado ── */}
            <div style={{ marginBottom: 16, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: showLastReport || showAddReport ? '1px solid var(--border)' : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>📌 Último report enviado</span>
                  {lastReport && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>semana {lastReport.week_label}</span>}
                  {!lastReport && !loadingLastReport && <span style={{ fontSize: 11, color: 'var(--text-light)' }}>nenhum salvo ainda</span>}
                  {loadingLastReport && <span style={{ fontSize: 11, color: 'var(--text-light)' }}>carregando...</span>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {lastReport && (
                    <button onClick={() => { setShowLastReport(p => !p); setShowAddReport(false) }}
                      style={{ fontSize: 11, padding: '4px 10px', borderRadius: 5, border: '1px solid var(--border)', background: showLastReport ? 'var(--accent-soft)' : '#fff', color: showLastReport ? 'var(--accent)' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 500 }}>
                      {showLastReport ? 'Fechar' : 'Ver report'}
                    </button>
                  )}
                  <button onClick={() => { setShowAddReport(p => !p); setShowLastReport(false) }}
                    style={{ fontSize: 11, padding: '4px 10px', borderRadius: 5, border: 'none', background: showAddReport ? 'var(--accent)' : 'var(--accent)', color: '#fff', cursor: 'pointer', fontWeight: 500 }}>
                    {showAddReport ? 'Cancelar' : '+ Adicionar report'}
                  </button>
                </div>
              </div>
              {showLastReport && lastReport && (
                <div style={{ padding: '14px 16px' }}>
                  <div style={{ background: '#ECE5DD', borderRadius: 8, padding: 12 }}>
                    <div style={{ background: '#fff', borderRadius: 8, padding: '10px 14px', fontSize: 12, lineHeight: 1.7, color: '#111', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {lastReport.report_text}
                    </div>
                  </div>
                </div>
              )}
              {showAddReport && (
                <div style={{ padding: '14px 16px' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>Cole o texto do último report enviado para este cliente:</div>
                  <textarea value={newReportText} onChange={e => setNewReportText(e.target.value)}
                    placeholder="Cole aqui o report enviado no WhatsApp..."
                    rows={8}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 13, lineHeight: 1.6, fontFamily: 'var(--font)', color: 'var(--text)', resize: 'vertical' }}
                    onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                    onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                    <button onClick={() => setShowAddReport(false)} style={{ padding: '7px 14px', borderRadius: 5, border: '1px solid var(--border-strong)', background: '#fff', fontSize: 13, cursor: 'pointer' }}>Cancelar</button>
                    <button onClick={() => saveReport(reportClient)} disabled={savingReport}
                      style={{ padding: '7px 14px', borderRadius: 5, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer', opacity: savingReport ? .7 : 1 }}>
                      {savingReport ? 'Salvando...' : 'Salvar report de referência'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ── Header do novo report ── */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>
                  {TEAM_EMOJIS[reportClient] || '🏥'} Novo report — {reportClient}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  Semana de referência: {week.label} · Revise antes de enviar
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={() => generateReport(reportClient)} style={{ padding: '7px 14px', borderRadius: 5, border: '1px solid var(--border-strong)', background: '#fff', fontSize: 13, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                  Regenerar
                </button>
                <button onClick={handleCopyReport} style={{ padding: '7px 14px', borderRadius: 5, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 500, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                  Copiar para WhatsApp
                </button>
              </div>
            </div>

            {/* Report preview */}
            <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: 20 }}>
              {/* WhatsApp-style preview */}
              <div style={{ background: '#ECE5DD', borderRadius: 8, padding: 16, fontFamily: 'system-ui, sans-serif' }}>
                <div style={{ background: '#fff', borderRadius: 8, padding: '12px 16px', maxWidth: 480, boxShadow: '0 1px 3px rgba(0,0,0,.1)', fontSize: 13, lineHeight: 1.6, color: '#111', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {reportText.split('\n').map((line, i) => {
                    // Bold: *text*
                    const parts = line.split(/(\*[^*]+\*)/g)
                    return <div key={i}>{parts.map((p, j) =>
                      p.startsWith('*') && p.endsWith('*')
                        ? <strong key={j}>{p.slice(1, -1)}</strong>
                        : p
                    )}{'\n'}</div>
                  })}
                </div>
                <div style={{ fontSize: 11, color: '#667781', textAlign: 'right', marginTop: 4 }}>
                  {new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>

            {/* Editable text area */}
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>✏️ Editar report antes de copiar:</div>
              <textarea
                value={reportText}
                onChange={e => setReportText(e.target.value)}
                style={{ width: '100%', minHeight: 200, padding: '12px 14px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13, lineHeight: 1.6, fontFamily: 'var(--font)', color: 'var(--text)', resize: 'vertical' }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── TaskRow ──────────────────────────────────────────────────
function TaskRow({ task, meeting, catalogo, onUpdate, onToast }) {
  const handleStatus = async (val) => {
    onUpdate(task.id, { status: val })
    const { error } = await supabase.from('bmo_tasks').update({ status: val }).eq('id', task.id)
    if (error) { onToast('Erro ao salvar status'); onUpdate(task.id, { status: task.status }) }
  }
  const handleField = async (field, val) => {
    onUpdate(task.id, { [field]: val })
    const { error } = await supabase.from('bmo_tasks').update({ [field]: val }).eq('id', task.id)
    if (error) onToast('Erro ao salvar')
  }
  const handleDone = async () => {
    const s = task.status === 'concluido' ? 'pendente' : 'concluido'
    await handleStatus(s); onToast(s === 'concluido' ? 'Concluída ✓' : 'Reaberta')
  }
  const handleCopy = () => {
    copyText(`[${meeting.title}]\nTarefa: ${task.description}\nResponsável: ${task.resp}${task.cliente?'\nCliente: '+task.cliente:''}\nData: ${meetingDateLabel(meeting)}\nPrazo: ${task.prazo_fixed||task.prazo||'—'}\nStatus: ${STATUS_LABEL[task.status]}`)
    onToast('Tarefa copiada ✓')
  }
  // Vínculo com o SOP: a tarefa da ata é subtarefa de uma tarefa do SOP. Validar = aprovar (só aprovada segue ao Sistema Interno).
  const clienteId = task.cliente_id || meeting.cliente_id || CLIENT_IDS[canonical(meeting.has_cliente ? task.cliente : meeting.team)]
  const sop = catalogo.find(c => c.id === task.sop_tarefa_id)
  const saveLink = async (patch, msg) => {
    onUpdate(task.id, patch)
    const { error } = await supabase.from('bmo_tasks').update(patch).eq('id', task.id)
    onToast(error ? 'Erro ao salvar o vínculo com o SOP' : msg)
  }
  const validar = id => saveLink({ sop_tarefa_id: id, cliente_id: clienteId, vinculo_status: 'validado', approved: true, approved_at: new Date().toISOString() }, `Vinculada a ${id} e aprovada ✓`)
  const descartar = () => saveLink({ sop_tarefa_id: null, vinculo_status: 'descartado', approved: false, approved_at: null }, 'Sugestão descartada')
  const sopSelect = label => (
    <select value="" onChange={e => e.target.value && validar(e.target.value)} title="Vincular a uma tarefa do SOP"
      style={{ fontSize:10, border:'1px dashed var(--border-strong)', borderRadius:10, padding:'1px 4px', background:'transparent', color:'var(--text-muted)', maxWidth:110, cursor:'pointer' }}>
      <option value="">{label}</option>
      {catalogo.map(c => <option key={c.id} value={c.id}>{c.id} · {c.tarefa}</option>)}
    </select>
  )
  const td = { padding:'9px 12px', verticalAlign:'top', borderBottom:'1px solid var(--border)' }
  const details = [
    task.criterio_aceite && `Critério de aceite: ${task.criterio_aceite}`,
    task.dependencia && `Dependência: ${task.dependencia}`,
    task.proximo_encaminhamento && `Próximo passo: ${task.proximo_encaminhamento}`,
    task.observacoes && `Obs.: ${task.observacoes}`,
  ].filter(Boolean).join('\n')
  const chip = { display:'inline-block', fontSize:10, fontWeight:600, padding:'1px 6px', borderRadius:4, marginRight:6, verticalAlign:'1px' }
  return (
    <tr style={{ background: task.status==='concluido'?'#FAFAF8':'#fff', opacity: task.status==='concluido'?.55:1 }} title={details || undefined}>
      <td style={td}>
        {task.prioridade && <span style={{ ...chip, background: task.prioridade==='P1'?'#FDEAEA':'#EEECE6', color: task.prioridade==='P1'?'#8A2020':'#5A584F' }}>{task.prioridade}</span>}
        <span style={{ fontSize:13, lineHeight:1.5, textDecoration:task.status==='concluido'?'line-through':'none', color:'var(--text)' }}>{task.description}</span>
        {task.frente && <span style={{ display:'inline-block', fontSize:11, padding:'1px 7px', borderRadius:20, background:'var(--bg)', color:'var(--text-muted)', marginLeft:8, border:'1px solid var(--border)' }}>{task.frente}</span>}
        {task.cliente && meeting.has_cliente && !meeting.cliente_id && <span style={{ display:'inline-block', fontSize:11, padding:'1px 7px', borderRadius:20, background:'#EAF1FA', color:'#1A4D8F', marginLeft:8 }}>{task.cliente}</span>}
        {clienteId && catalogo.length > 0 && (
          <span style={{ display:'inline-flex', gap:4, alignItems:'center', marginLeft:8, verticalAlign:'middle' }}>
            {sop && task.vinculo_status === 'validado' && <span title={sop.tarefa} style={{ fontSize:10, padding:'1px 7px', borderRadius:20, background:'var(--purple-soft)', color:'var(--purple)', fontWeight:500 }}>🧭 {sop.id}</span>}
            {sop && task.vinculo_status === 'sugerido' && <>
              <span title={`Sugestão: ${sop.tarefa}`} style={{ fontSize:10, padding:'1px 7px', borderRadius:20, background:'var(--amber-soft)', color:'var(--amber)', fontWeight:500 }}>🧭 {sop.id}?</span>
              <button onClick={() => validar(sop.id)} title="Validar vínculo e aprovar" style={{ fontSize:10, border:'none', background:'var(--green-soft)', color:'var(--green)', borderRadius:10, padding:'1px 6px' }}>✓</button>
              <button onClick={descartar} title="Descartar sugestão" style={{ fontSize:10, border:'none', background:'var(--red-soft)', color:'var(--red)', borderRadius:10, padding:'1px 6px' }}>✕</button>
              {sopSelect('corrigir')}
            </>}
            {!(sop && ['validado', 'sugerido'].includes(task.vinculo_status)) && sopSelect('+ SOP')}
          </span>
        )}
      </td>
      <td style={{...td, minWidth:100}}><EditableCell value={task.resp} onChange={v=>handleField('resp',v)}/></td>
      <td style={{...td, minWidth:80}}><span style={{fontSize:11,color:'var(--text-muted)',whiteSpace:'nowrap'}}>{meetingDateLabel(meeting)}</span></td>
      <td style={{...td, minWidth:110}}>
        {task.prazo_fixed ? <span style={{fontSize:12,color:'var(--amber)',fontWeight:500}}>{task.prazo_fixed}</span>
          : <input type="date" value={task.prazo||''} onChange={e=>handleField('prazo',e.target.value)}
              style={{fontSize:11,border:'1px solid transparent',borderRadius:5,padding:'3px 6px',background:'transparent',color:'var(--text)',cursor:'pointer'}}
              onFocus={e=>{e.target.style.borderColor='var(--accent)';e.target.style.background='#fff'}}
              onBlur={e=>{e.target.style.borderColor='transparent';e.target.style.background='transparent'}} />}
      </td>
      <td style={{...td, minWidth:105}}><StatusSelect value={task.status} onChange={handleStatus}/></td>
      <td style={{...td, width:72}}>
        <div style={{display:'flex',gap:3,justifyContent:'flex-end'}}>
          <button onClick={handleDone} title="Concluir" style={{width:26,height:26,borderRadius:5,border:'1px solid transparent',background:'none',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--text-light)',cursor:'pointer'}}
            onMouseEnter={e=>{e.currentTarget.style.background='#E6F4EE';e.currentTarget.style.color='#1A6B4A';e.currentTarget.style.borderColor='#1A6B4A'}}
            onMouseLeave={e=>{e.currentTarget.style.background='none';e.currentTarget.style.color='var(--text-light)';e.currentTarget.style.borderColor='transparent'}}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          </button>
          <button onClick={handleCopy} title="Copiar" style={{width:26,height:26,borderRadius:5,border:'1px solid transparent',background:'none',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--text-light)',cursor:'pointer'}}
            onMouseEnter={e=>{e.currentTarget.style.background='var(--bg)';e.currentTarget.style.borderColor='var(--border)'}}
            onMouseLeave={e=>{e.currentTarget.style.background='none';e.currentTarget.style.borderColor='transparent'}}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>
      </td>
    </tr>
  )
}


// ─── NewTaskModal ─────────────────────────────────────────────
function NewTaskModal({ meeting, meetings, onClose, onSave, onToast }) {
  const [desc, setDesc] = useState('')
  const [resp, setResp] = useState('')
  const [prazo, setPrazo] = useState('')
  const [cliente, setCliente] = useState('')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!desc.trim()) { onToast('Descreva a tarefa antes de salvar'); return }
    if (!resp.trim()) { onToast('Informe o responsável'); return }
    setSaving(true)
    const id = `manual-${meeting.id}-${Date.now()}`
    const newTask = {
      id,
      meeting_id: meeting.id,
      description: desc.trim(),
      resp: resp.trim(),
      cliente: cliente.trim() || (meeting.cliente_id ? meeting.team : ''),
      cliente_tag: meeting.cliente_id ? `tag-${meeting.cliente_id}` : 'tag-nd',
      ...(meeting.cliente_id ? { cliente_id: meeting.cliente_id } : {}),
      origem: 'manual',
      prazo: prazo,
      prazo_fixed: '',
      status: 'pendente',
      sort_order: 999,
    }
    const { error } = await supabase.from('bmo_tasks').insert(newTask)
    if (error) { onToast('Erro ao salvar tarefa'); setSaving(false); return }
    onSave(newTask)
    onToast('Tarefa criada ✓')
    onClose()
  }

  const inputStyle = {
    width: '100%', padding: '9px 12px', borderRadius: 6,
    border: '1px solid var(--border)', fontSize: 13,
    fontFamily: 'var(--font)', color: 'var(--text)',
    outline: 'none', transition: 'border-color .15s',
  }
  const labelStyle = { fontSize: 12, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 5, display: 'block' }

  return (
    <div onClick={e => e.target === e.currentTarget && onClose()} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 400
    }}>
      <div style={{ background: '#fff', borderRadius: 10, border: '1px solid var(--border)', width: 480, maxWidth: '92vw', padding: 24, boxShadow: '0 8px 32px rgba(0,0,0,.12)' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>Nova tarefa</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{meeting.title}</div>
          </div>
          <button onClick={onClose} style={{ width: 28, height: 28, borderRadius: 6, border: '1px solid var(--border)', background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Fields */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={labelStyle}>Descrição da tarefa *</label>
            <textarea
              value={desc}
              onChange={e => setDesc(e.target.value)}
              placeholder="Descreva a tarefa..."
              autoFocus
              rows={3}
              style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
              onFocus={e => e.target.style.borderColor = 'var(--accent)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Responsável *</label>
              <input
                value={resp}
                onChange={e => setResp(e.target.value)}
                placeholder="Ex: Felipe, Darlan..."
                style={inputStyle}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>
            <div>
              <label style={labelStyle}>Prazo</label>
              <input
                type="date"
                value={prazo}
                onChange={e => setPrazo(e.target.value)}
                style={inputStyle}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>
          </div>
          {meeting.has_cliente && !meeting.cliente_id && (
            <div>
              <label style={labelStyle}>Cliente</label>
              <input
                value={cliente}
                onChange={e => setCliente(e.target.value)}
                placeholder="Nome do cliente relacionado"
                style={inputStyle}
                onFocus={e => e.target.style.borderColor = 'var(--accent)'}
                onBlur={e => e.target.style.borderColor = 'var(--border)'}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
          <button onClick={onClose} style={{ padding: '8px 16px', borderRadius: 6, border: '1px solid var(--border-strong)', background: '#fff', fontSize: 13, cursor: 'pointer', color: 'var(--text)' }}>
            Cancelar
          </button>
          <button onClick={handleSave} disabled={saving} style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 500, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? .7 : 1, display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            {saving ? 'Salvando...' : 'Criar tarefa'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── MeetingBlock ─────────────────────────────────────────────
// Bloco recolhível de uma reunião transcrita: nome, data, nº de tarefas por status
function MeetingBlock({ meeting, catalogo, tasks, statusFilter, open, onToggle, onUpdate, onAdd, onToast }) {
  const [showNewTask, setShowNewTask] = useState(false)
  const color = colorFor(meeting.team)
  const counts = countByStatus(tasks)
  const visibleTasks = tasks.filter(t => statusFilter === 'all' || t.status === statusFilter)
  const dateLabel = meetingDateLabel(meeting)
  const sourceLabel = meeting.source === 'gemini' ? '✦ Gemini' : meeting.source === 'tldv' ? '● tl;dv' : meeting.source === 'calendar' ? '📅 Agenda' : meeting.source === 'manual' ? '✎ Manual' : meeting.source === 'sop' ? '🧭 SOP' : null

  const handleCopyMeeting = (e) => {
    e.stopPropagation()
    const lines = [`${meeting.title} — ${dateLabel}\n`]
    visibleTasks.forEach(t => lines.push(`• ${t.description} | ${t.resp} | ${t.prazo_fixed||t.prazo||'—'} | ${STATUS_LABEL[t.status]}`))
    copyText(lines.join('\n')); onToast('Reunião copiada ✓')
  }
  const th = { padding:'7px 12px', textAlign:'left', fontSize:10, fontWeight:600, color:'var(--text-muted)', textTransform:'uppercase', letterSpacing:'.05em', whiteSpace:'nowrap', background:'var(--bg)', borderBottom:'1px solid var(--border)' }
  const linkBtn = { fontSize:11, color:'var(--accent)', background:'none', border:'none', padding:'4px 8px', borderRadius:5, fontWeight:500, cursor:'pointer', textDecoration:'none', whiteSpace:'nowrap' }

  return (
    <div style={{ marginBottom: 10, borderRadius: 8, border: `1px solid ${open ? color + '55' : 'var(--border)'}`, background: '#fff', overflow: 'hidden', borderLeft: `3px solid ${color}` }}>
      {/* Cabeçalho clicável */}
      <div role="button" tabIndex={0} aria-expanded={open}
        onClick={onToggle}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle() } }}
        style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 14px', cursor:'pointer', userSelect:'none', flexWrap:'wrap' }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--bg)'}
        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" strokeWidth="2.5"
          style={{ flexShrink:0, transition:'transform .15s', transform: open ? 'rotate(90deg)' : 'none' }}>
          <polyline points="9 6 15 12 9 18"/>
        </svg>
        <div style={{ minWidth: 0, flex: '1 1 260px' }}>
          <div style={{ fontSize:13, fontWeight:600, color:'var(--text)' }}>{meeting.title}</div>
          <div style={{ fontSize:11, color:'var(--text-muted)', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
            <span>📅 {dateLabel}</span>
            {/inferida/i.test(meeting.date_label || '') && <span title="Data deduzida a partir das anotações; confirme abrindo a ata" style={{ fontSize:10, background:'var(--amber-soft)', color:'var(--amber)', padding:'1px 6px', borderRadius:10, fontWeight:500 }}>data a confirmar</span>}
            <span>· {tasks.length} {tasks.length === 1 ? 'tarefa' : 'tarefas'}</span>
            {sourceLabel && <span style={{ fontSize:10, background:'var(--accent-soft)', color:'var(--accent)', padding:'1px 6px', borderRadius:10, fontWeight:500 }}>{sourceLabel}</span>}
          </div>
        </div>
        <StatusCounts counts={counts} compact />
        <div style={{ display:'flex', gap:4, alignItems:'center' }} onClick={e => e.stopPropagation()}>
          {meeting.ata_url && <a href={meeting.ata_url} target="_blank" rel="noreferrer" style={linkBtn}
            onMouseEnter={e=>e.currentTarget.style.background='var(--accent-soft)'}
            onMouseLeave={e=>e.currentTarget.style.background='none'}>Abrir ata ↗</a>}
          <button onClick={handleCopyMeeting} style={linkBtn}
            onMouseEnter={e=>e.currentTarget.style.background='var(--accent-soft)'}
            onMouseLeave={e=>e.currentTarget.style.background='none'}>Copiar</button>
          <button onClick={() => setShowNewTask(true)} title="Nova tarefa nesta reunião" style={{ display:'flex', alignItems:'center', gap:4, fontSize:11, color:'#fff', background:'var(--accent)', border:'none', padding:'5px 9px', borderRadius:5, fontWeight:500, cursor:'pointer' }}>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Tarefa
          </button>
        </div>
      </div>

      {/* Corpo: tarefas */}
      {open && (
        <div style={{ borderTop:'1px solid var(--border)' }}>
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <colgroup><col/><col style={{width:150}}/><col style={{width:90}}/><col style={{width:115}}/><col style={{width:105}}/><col style={{width:72}}/></colgroup>
            <thead><tr><th style={th}>Tarefa</th><th style={th}>Responsável</th><th style={th}>Reunião</th><th style={th}>Prazo</th><th style={th}>Status</th><th style={th}></th></tr></thead>
            <tbody>
              {visibleTasks.map(t => <TaskRow key={t.id} task={t} meeting={meeting} catalogo={catalogo} onUpdate={onUpdate} onToast={onToast}/>)}
              {visibleTasks.length === 0 && (
                <tr><td colSpan={6} style={{ padding:'18px 16px', textAlign:'center', color:'var(--text-muted)', fontSize:13 }}>
                  Nenhuma tarefa {statusFilter !== 'all' ? `com status "${STATUS_LABEL[statusFilter]}"` : 'nesta reunião'} · <button onClick={() => setShowNewTask(true)} style={{ color:'var(--accent)', background:'none', border:'none', cursor:'pointer', fontSize:13, fontWeight:500 }}>+ Adicionar tarefa</button>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {showNewTask && (
        <NewTaskModal meeting={meeting} onClose={() => setShowNewTask(false)} onSave={onAdd} onToast={onToast} />
      )}
    </div>
  )
}

// ─── ClientSection ────────────────────────────────────────────
// Agrupa os blocos de reunião de um cliente, da reunião mais recente para a mais antiga
function ClientSection({ client, catalogo, meetings, tasksByMeeting, statusFilter, isOpen, onToggle, onSetAll, onUpdate, onAdd, onToast }) {
  const color = colorFor(client)
  const allTasks = meetings.flatMap(m => tasksByMeeting[m.id] || [])
  const counts = countByStatus(allTasks)
  const allOpen = meetings.every(m => isOpen(m))
  return (
    <section style={{ marginBottom: 28 }}>
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10, flexWrap:'wrap' }}>
        <div style={{ width:30, height:30, borderRadius:7, background:color+'22', display:'flex', alignItems:'center', justifyContent:'center', fontSize:15, flexShrink:0 }}>{TEAM_EMOJIS[client] || '🏥'}</div>
        <div style={{ minWidth:0 }}>
          <div style={{ fontSize:15, fontWeight:600, color:'var(--text)' }}>{client}</div>
          <div style={{ fontSize:11, color:'var(--text-muted)' }}>{meetings.length} {meetings.length === 1 ? 'reunião' : 'reuniões'} · {allTasks.length} tarefas · última em {meetingDateLabel(meetings[0])}</div>
        </div>
        <div style={{ marginLeft:'auto', display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' }}>
          <StatusCounts counts={counts} />
          <button onClick={() => onSetAll(meetings, !allOpen)} style={{ fontSize:11, color:'var(--text-muted)', background:'#fff', border:'1px solid var(--border)', padding:'4px 10px', borderRadius:5, cursor:'pointer', whiteSpace:'nowrap' }}>
            {allOpen ? 'Recolher todas' : 'Expandir todas'}
          </button>
        </div>
      </div>
      {meetings.map(m => (
        <MeetingBlock key={m.id} meeting={m} catalogo={catalogo} tasks={tasksByMeeting[m.id] || []} statusFilter={statusFilter}
          open={isOpen(m)} onToggle={() => onToggle(m)} onUpdate={onUpdate} onAdd={onAdd} onToast={onToast} />
      ))}
    </section>
  )
}

// ─── Main App ─────────────────────────────────────────────────
export default function App() {
  const [meetings, setMeetings] = useState([])
  const [tasks, setTasks] = useState([])
  const [clients, setClients] = useState(() => ALL_CLIENTS.map(c => ({ ...c, nome: c.key })))
  const [catalogo, setCatalogo] = useState([])
  const [loading, setLoading] = useState(true)
  const [clientFilter, setClientFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [toast, setToast] = useState(null)
  const [showCopy, setShowCopy] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState(null)
  const [activeTab, setActiveTab] = useState('tarefas') // 'tarefas' | 'reports' | 'sop'
  const [openState, setOpenState] = useState({}) // { [meetingId]: true|false } — escolha explícita do usuário

  const showToast = (msg) => setToast(msg)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [{ data: mData }, { data: tData }, { data: cData }, { data: sData }] = await Promise.all([
      supabase.from('bmo_meetings').select('*').order('created_at'),
      supabase.from('bmo_tasks').select('*').order('sort_order'),
      supabase.from('bmo_clientes').select('*').order('nome'),
      supabase.from('bmo_sop_catalogo').select('*').eq('ativo', true).order('sequencia'),
    ])
    if (cData?.length) {
      const idx = {}
      cData.forEach(c => { [c.nome, ...(c.grafias || [])].forEach(n => { idx[norm(n)] = c.nome }) })
      CLIENT_INDEX = idx
      CLIENT_IDS = Object.fromEntries(cData.map(c => [c.nome, c.id]))
      CLIENT_NAMES = Object.fromEntries(cData.map(c => [c.id, c.nome]))
      setClients(toClients(cData))
    }
    if (sData) setCatalogo(sData)
    if (mData) setMeetings(mData)
    if (tData) setTasks(tData)
    setLoading(false)
    setLastSync(new Date())
  }, [])

  useEffect(() => { loadData() }, [loadData])

  useEffect(() => {
    const channel = supabase.channel('bmo_tasks_changes')
      .on('postgres_changes', { event:'UPDATE', schema:'public', table:'bmo_tasks' }, payload => {
        setTasks(prev => prev.map(t => t.id===payload.new.id ? {...t,...payload.new} : t))
      })
      .on('postgres_changes', { event:'INSERT', schema:'public', table:'bmo_meetings' }, () => loadData())
      .on('postgres_changes', { event:'INSERT', schema:'public', table:'bmo_tasks' }, () => loadData())
      .on('postgres_changes', { event:'*', schema:'public', table:'bmo_clientes' }, () => loadData())
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [loadData])

  const updateTask = useCallback((id, patch) => {
    setTasks(prev => prev.map(t => t.id===id ? {...t,...patch} : t))
  }, [])

  const addTask = useCallback((newTask) => {
    setTasks(prev => [...prev, newTask])
  }, [])

  const exportCSV = () => {
    const filtered = meetings.filter(m => clientFilter==='all'||sameClient(m.team, clientFilter)||(m.has_cliente&&tasks.some(t=>t.meeting_id===m.id&&sameClient(t.cliente, clientFilter))))
    const rows = [['Reunião','Data Reunião','Equipe','Tarefa','Responsável','Cliente','Prazo','Status']]
    filtered.forEach(m => {
      tasks.filter(t=>t.meeting_id===m.id&&t.status!=='bloqueado'&&(statusFilter==='all'||t.status===statusFilter)).forEach(t=>{
        rows.push([`"${m.title}"`,`"${m.date_label.split('—')[0].trim()}"`,`"${m.team}"`,`"${t.description}"`,`"${t.resp}"`,`"${t.cliente||''}"`,`"${t.prazo_fixed||t.prazo||''}"`,`"${STATUS_LABEL[t.status]}"`])
      })
    })
    const csv = '\uFEFF'+rows.map(r=>r.join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}))
    a.download = `tarefas_bmo_${new Date().toISOString().slice(0,10)}.csv`; a.click()
    showToast('CSV exportado ✓')
  }

  const handleSync = async () => { setSyncing(true); await loadData(); setSyncing(false); showToast('Base atualizada ✓') }

  // ── Agrupamento: cliente → reuniões (mais recente primeiro) → tarefas ──
  const meetingById = Object.fromEntries(meetings.map(m => [m.id, m]))
  const tasksByMeeting = {}
  tasks.forEach(t => { (tasksByMeeting[t.meeting_id] ||= []).push(t) })
  const groupsMap = {}
  meetings.forEach(m => {
    if (!(tasksByMeeting[m.id]?.length) && !m.cliente_id) return // reunião vazia sem cliente: não exibe
    ;(groupsMap[meetingClient(m)] ||= []).push(m)
  })
  Object.values(groupsMap).forEach(list => list.sort((a, b) => meetingDate(b) - meetingDate(a)))
  const clientNames = Object.keys(groupsMap).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const visibleGroups = clientNames
    .filter(c => clientFilter === 'all' || sameClient(c, clientFilter))
    .map(c => ({ client: c, meetings: groupsMap[c].filter(m => statusFilter === 'all' || (tasksByMeeting[m.id] || []).some(t => t.status === statusFilter)) }))
    .filter(g => g.meetings.length > 0)

  // Aberto por padrão: só a reunião mais recente de cada cliente
  const latestIds = new Set(Object.values(groupsMap).map(list => list[0]?.id))
  const isOpen = m => openState[m.id] ?? latestIds.has(m.id)
  const toggleMeeting = m => setOpenState(prev => ({ ...prev, [m.id]: !isOpen(m) }))
  const setAllMeetings = (list, value) => setOpenState(prev => ({ ...prev, ...Object.fromEntries(list.map(m => [m.id, value])) }))
  const setAllVisible = value => setAllMeetings(visibleGroups.flatMap(g => g.meetings), value)

  const filteredTasks = tasks.filter(t => {
    const m = meetingById[t.meeting_id]; if (!m) return false
    const clientOk = clientFilter === 'all' || sameClient(meetingClient(m), clientFilter)
    const statusOk = statusFilter === 'all' || t.status === statusFilter
    return clientOk && statusOk
  })
  const done = filteredTasks.filter(t=>t.status==='concluido').length
  const pending = filteredTasks.filter(t=>t.status==='pendente').length
  const visibleMeetingCount = visibleGroups.reduce((n, g) => n + g.meetings.length, 0)

  const clientCounts = {}
  tasks.forEach(t => {
    const m = meetingById[t.meeting_id]; if (!m) return
    const c = meetingClient(m)
    clientCounts[c] = (clientCounts[c] || 0) + 1
  })

  const btnBase = { display:'inline-flex', alignItems:'center', gap:6, padding:'7px 14px', borderRadius:5, fontSize:13, fontWeight:500, cursor:'pointer', border:'1px solid var(--border-strong)', background:'#fff', color:'var(--text)', whiteSpace:'nowrap' }
  const btnPrimary = { ...btnBase, background:'var(--accent)', color:'#fff', border:'none' }
  const btnGreen = { ...btnBase, background:'#1A6B4A', color:'#fff', border:'none' }

  const sidebarBtn = (key, color) => ({ display:'flex', alignItems:'center', gap:8, width:'100%', padding:'7px 10px', borderRadius:5, border:'none', background:clientFilter===key?'var(--accent-soft)':'transparent', cursor:'pointer', textAlign:'left', fontSize:13, color:clientFilter===key?'var(--accent)':'var(--text-muted)', fontWeight:clientFilter===key?500:400 })
  const statusPill = (s) => ({ display:'flex', alignItems:'center', gap:7, width:'100%', padding:'6px 10px', borderRadius:5, border:'none', background:statusFilter===s?'var(--bg)':'transparent', cursor:'pointer', fontSize:12, color:statusFilter===s?'var(--text)':'var(--text-muted)', fontWeight:statusFilter===s?500:400 })
  const tabStyle = (t) => ({ padding:'8px 18px', borderRadius:6, border:'none', cursor:'pointer', fontSize:13, fontWeight:500, background:activeTab===t?'var(--accent)':'transparent', color:activeTab===t?'#fff':'var(--text-muted)', transition:'all .15s' })

  return (
    <div style={{ display:'flex', flexDirection:'column', minHeight:'100vh' }}>
      <style>{`@keyframes fadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}} @keyframes spin{to{transform:rotate(360deg)}}`}</style>

      {/* HEADER */}
      <header style={{ background:'#fff', borderBottom:'1px solid var(--border)', padding:'14px 24px', display:'flex', alignItems:'center', justifyContent:'space-between', position:'sticky', top:0, zIndex:200 }}>
        <div style={{ display:'flex', alignItems:'center', gap:12 }}>
          <div style={{ width:28, height:28, background:'var(--accent)', borderRadius:6, display:'flex', alignItems:'center', justifyContent:'center' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/></svg>
          </div>
          <div>
            <div style={{ fontSize:15, fontWeight:600 }}>Gerenciador de Tarefas — BMO Gestão</div>
            <div style={{ fontSize:11, color:'var(--text-muted)' }}>
              {filteredTasks.length} tarefas · {done} concluídas
              {lastSync && ` · Sync: ${lastSync.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}`}
            </div>
          </div>
          {/* Tabs */}
          <div style={{ display:'flex', gap:4, marginLeft:24, background:'var(--bg)', borderRadius:8, padding:4 }}>
            <button style={tabStyle('tarefas')} onClick={()=>setActiveTab('tarefas')}>📋 Tarefas</button>
            <button style={tabStyle('reports')} onClick={()=>setActiveTab('reports')}>📊 Reports</button>
            <button style={tabStyle('sop')} onClick={()=>setActiveTab('sop')}>🧭 Processo SOP</button>
          </div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <button style={btnGreen} onClick={handleSync} disabled={syncing}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={syncing?{animation:'spin 1s linear infinite'}:{}}>
              <polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
            </svg>
            {syncing ? 'Atualizando...' : 'Atualizar'}
          </button>
          {activeTab === 'tarefas' && <>
            <button style={btnBase} onClick={()=>setShowCopy(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              Copiar
            </button>
            <button style={btnPrimary} onClick={exportCSV}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              Exportar CSV
            </button>
          </>}
        </div>
      </header>

      <div style={{ display:'flex', flex:1 }}>
        {/* SIDEBAR — only on tarefas tab */}
        {activeTab === 'tarefas' && (
          <aside style={{ width:'var(--sidebar)', background:'#fff', borderRight:'1px solid var(--border)', display:'flex', flexDirection:'column', position:'sticky', top:57, height:'calc(100vh - 57px)', overflowY:'auto', flexShrink:0 }}>
            <div style={{ padding:'16px 12px 8px' }}>
              <div style={{ fontSize:10, fontWeight:600, color:'var(--text-light)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8, padding:'0 4px' }}>Clientes</div>
              <button style={sidebarBtn('all','#9B9890')} onClick={()=>setClientFilter('all')}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:'#9B9890', flexShrink:0 }}/>
                Todos
                <span style={{ marginLeft:'auto', fontSize:11, background:'var(--bg)', border:'1px solid var(--border)', padding:'1px 6px', borderRadius:10, color:'var(--text-muted)' }}>{tasks.length}</span>
              </button>
            </div>
            <div style={{ height:1, background:'var(--border)', margin:'4px 12px' }}/>
            <div style={{ padding:'8px 12px' }}>
              <div style={{ fontSize:10, fontWeight:600, color:'var(--text-light)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8, padding:'0 4px' }}>Equipes</div>
              {[{key:'Squad Palermo',color:'#5B3FA0'},{key:'Gerentes de Contas',color:'#8A4500'},{key:'Interno BMO',color:'#5A584F'}].map(({key,color})=>(
                <button key={key} style={sidebarBtn(key,color)} onClick={()=>setClientFilter(key)}>
                  <div style={{ width:8, height:8, borderRadius:'50%', background:color, flexShrink:0 }}/>{key}
                  <span style={{ marginLeft:'auto', fontSize:11, background:clientFilter===key?'var(--accent)':'var(--bg)', border:`1px solid ${clientFilter===key?'var(--accent)':'var(--border)'}`, padding:'1px 6px', borderRadius:10, color:clientFilter===key?'#fff':'var(--text-muted)' }}>{clientCounts[key]||0}</span>
                </button>
              ))}
            </div>
            <div style={{ height:1, background:'var(--border)', margin:'4px 12px' }}/>
            <div style={{ padding:'8px 12px' }}>
              <div style={{ fontSize:10, fontWeight:600, color:'var(--text-light)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8, padding:'0 4px' }}>Clínicas</div>
              {clients.map(({key,color})=>(
                <button key={key} style={sidebarBtn(key,color)} onClick={()=>setClientFilter(key)}>
                  <div style={{ width:8, height:8, borderRadius:'50%', background:color, flexShrink:0 }}/>{key}
                  <span style={{ marginLeft:'auto', fontSize:11, background:clientFilter===key?'var(--accent)':'var(--bg)', border:`1px solid ${clientFilter===key?'var(--accent)':'var(--border)'}`, padding:'1px 6px', borderRadius:10, color:clientFilter===key?'#fff':'var(--text-muted)' }}>{clientCounts[key]||0}</span>
                </button>
              ))}
            </div>
            <div style={{ height:1, background:'var(--border)', margin:'4px 12px' }}/>
            <div style={{ padding:'8px 12px 16px' }}>
              <div style={{ fontSize:10, fontWeight:600, color:'var(--text-light)', textTransform:'uppercase', letterSpacing:'.06em', marginBottom:8, padding:'0 4px' }}>Status</div>
              {[['all','📋','Todas'],['pendente','🔲','Pendente'],['andamento','🔄','Em andamento'],['concluido','✅','Concluída'],['bloqueado','🚫','Bloqueada']].map(([s,icon,label])=>(
                <button key={s} style={statusPill(s)} onClick={()=>setStatusFilter(s)}>
                  <span style={{ fontSize:13, width:16, textAlign:'center' }}>{icon}</span> {label}
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* MAIN */}
        <main style={{ flex:1, padding:'24px 28px', overflowY:'auto', minWidth:0 }}>
          {activeTab === 'tarefas' && <>
            {/* Stats */}
            <div style={{ display:'flex', gap:12, marginBottom:22, flexWrap:'wrap' }}>
              {[{num:filteredTasks.length,lbl:'tarefas',color:'var(--text)'},{num:done,lbl:'concluídas',color:'#1A6B4A'},{num:pending,lbl:'pendentes',color:'#8A5A00'},{num:visibleMeetingCount,lbl:'reuniões',color:'#5B3FA0'}].map(({num,lbl,color})=>(
                <div key={lbl} style={{ background:'#fff', border:'1px solid var(--border)', borderRadius:8, padding:'14px 18px', minWidth:100 }}>
                  <div style={{ fontSize:22, fontWeight:600, color }}>{loading?'—':num}</div>
                  <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>{lbl}</div>
                </div>
              ))}
              <div style={{ marginLeft:'auto', display:'flex', gap:6, alignItems:'flex-end' }}>
                <button onClick={() => setAllVisible(true)} style={{ fontSize:12, color:'var(--text-muted)', background:'#fff', border:'1px solid var(--border)', padding:'6px 12px', borderRadius:5, cursor:'pointer' }}>Expandir tudo</button>
                <button onClick={() => setAllVisible(false)} style={{ fontSize:12, color:'var(--text-muted)', background:'#fff', border:'1px solid var(--border)', padding:'6px 12px', borderRadius:5, cursor:'pointer' }}>Recolher tudo</button>
              </div>
            </div>
            {loading ? (
              <div style={{ textAlign:'center', padding:60, color:'var(--text-muted)', fontSize:14 }}>
                <div style={{ fontSize:32, marginBottom:12, animation:'spin 1s linear infinite', display:'inline-block' }}>⟳</div>
                <div>Carregando dados do Supabase...</div>
              </div>
            ) : visibleGroups.length === 0 ? (
              <div style={{ textAlign:'center', padding:60, color:'var(--text-muted)', fontSize:14 }}>Nenhuma reunião com tarefas para este filtro.</div>
            ) : (
              visibleGroups.map(g => (
                <ClientSection key={g.client} client={g.client} catalogo={catalogo} meetings={g.meetings} tasksByMeeting={tasksByMeeting}
                  statusFilter={statusFilter} isOpen={isOpen} onToggle={toggleMeeting} onSetAll={setAllMeetings}
                  onUpdate={updateTask} onAdd={addTask} onToast={showToast}/>
              ))
            )}
          </>}

          {activeTab === 'reports' && (
            <div>
              <div style={{ marginBottom:20 }}>
                <h2 style={{ fontSize:16, fontWeight:600, color:'var(--text)', marginBottom:4 }}>Reports Semanais</h2>
                <p style={{ fontSize:13, color:'var(--text-muted)' }}>
                  Selecione um cliente para gerar o report automaticamente com base nas tarefas cadastradas.
                  Semana atual: <strong>{getWeekRange().label}</strong> · Tarefas bloqueadas são excluídas automaticamente.
                </p>
              </div>
              <ReportView clients={clients} meetings={meetings} tasks={tasks} onToast={showToast}/>
            </div>
          )}

          {activeTab === 'sop' && (
            <SopView clients={clients} catalogo={catalogo} meetings={meetings} tasks={tasks} onClientsChange={loadData} onReload={loadData} onToast={showToast}/>
          )}
        </main>
      </div>

      {showCopy && <CopyModal meetings={meetings} tasks={tasks} clientFilter={clientFilter} statusFilter={statusFilter} onClose={()=>setShowCopy(false)} onToast={showToast}/>}
      {toast && <Toast message={toast} onHide={()=>setToast(null)}/>}
    </div>
  )
}
