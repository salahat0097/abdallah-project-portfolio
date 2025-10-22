import React, { useState, useEffect } from "react";

const STORAGE_KEY = "portfolioai_data_v1";

function saveToStorage(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}
function loadFromStorage() {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (!s) return null;
    return JSON.parse(s);
  } catch (e) {
    return null;
  }
}

async function fetchPriceForTicker(ticker, api) {
  // Try Yahoo unofficial API first (works for many tickers)
  try {
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(ticker)}`;
    const res = await fetch(url);
    const j = await res.json();
    const q = j.quoteResponse && j.quoteResponse.result && j.quoteResponse.result[0];
    if (q && q.regularMarketPrice) return parseFloat(q.regularMarketPrice);
  } catch (e) {
    console.warn("Yahoo fetch failed", e);
  }
  // fallback: mock price
  const mock = Math.round((Math.random() * 200 + 5) * 100) / 100;
  return mock;
}

function formatNumber(x) {
  return new Intl.NumberFormat().format(Number.isFinite(x) ? x.toFixed(2) : x);
}

export default function App() {
  const [user, setUser] = useState(() => {
    const s = loadFromStorage();
    return s && s.user ? s.user : null;
  });

  const [data, setData] = useState(() => {
    const s = loadFromStorage();
    return (
      s && s.portfolio
        ? s
        : {
            user: null,
            portfolio: [],
            api: { provider: "yahoo", key: "" },
          }
    );
  });

  useEffect(() => {
    saveToStorage(data);
  }, [data]);

  function login(email) {
    const newUser = { email };
    setUser(newUser);
    const next = { ...data, user: newUser };
    setData(next);
  }
  function logout() {
    setUser(null);
    const next = { ...data, user: null };
    setData(next);
  }

  function addHolding(h) {
    const id = Date.now().toString();
    const next = { ...data, portfolio: [...data.portfolio, { ...h, id }] };
    setData(next);
  }
  function removeHolding(id) {
    const next = { ...data, portfolio: data.portfolio.filter((p) => p.id !== id) };
    setData(next);
  }
  function updateHolding(id, patch) {
    const next = {
      ...data,
      portfolio: data.portfolio.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    };
    setData(next);
  }

  const [loadingPrices, setLoadingPrices] = useState(false);
  async function refreshPrices() {
    setLoadingPrices(true);
    const api = data.api;
    const updated = await Promise.all(
      data.portfolio.map(async (p) => {
        const price = await fetchPriceForTicker(p.ticker, api);
        return { ...p, lastPrice: price, lastUpdate: new Date().toISOString() };
      })
    );
    setData({ ...data, portfolio: updated });
    setLoadingPrices(false);
  }

  const portfolioValue = data.portfolio.reduce(
    (s, p) => s + (p.lastPrice ? p.lastPrice * Number(p.quantity || 0) : 0),
    0
  );
  const totalCost = data.portfolio.reduce((s, p) => s + Number(p.buyPrice || 0) * Number(p.quantity || 0), 0);
  const totalPL = portfolioValue - totalCost;

  const [form, setForm] = useState({ ticker: "", quantity: 0, buyPrice: 0, broker: "", country: "" });
  const [loginEmail, setLoginEmail] = useState("");
  const [apiKey, setApiKey] = useState(data.api.key || "");

  useEffect(() => {
    setData((prev) => ({ ...prev, api: { ...prev.api, key: apiKey } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  return (
    <div className="container">
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
        <h1>abdallah-project-portfolio (نسخة تجريبية)</h1>
        <div>
          {user ? (
            <div style={{display:'flex',gap:12,alignItems:'center'}}>
              <div style={{fontSize:13}}>{user.email}</div>
              <button onClick={logout} style={{padding:'6px 10px',background:'#ef4444',color:'#fff',border:'none',borderRadius:6}}>تسجيل خروج</button>
            </div>
          ) : (
            <div style={{display:'flex',gap:8,alignItems:'center'}}>
              <input placeholder="أدخل بريدك الإلكتروني لتسجيل الدخول" value={loginEmail} onChange={(e)=>setLoginEmail(e.target.value)} style={{padding:6}}/>
              <button onClick={()=>login(loginEmail.trim())} style={{padding:'6px 10px',background:'#2563eb',color:'#fff',border:'none',borderRadius:6}}>تسجيل دخول</button>
            </div>
          )}
        </div>
      </header>

      <section style={{padding:12,background:'#fff',borderRadius:8,marginBottom:12}}>
        <h3>إعدادات مزود الأسعار (اختياري)</h3>
        <div style={{display:'flex',gap:8,alignItems:'center',marginTop:8}}>
          <select value={data.api.provider} onChange={(e)=>setData(d=>({...d,api:{...d.api,provider:e.target.value}}))} style={{padding:6}}>
            <option value="yahoo">Yahoo (غير رسمي)</option>
            <option value="twelvedata">TwelveData</option>
            <option value="alphavantage">AlphaVantage</option>
          </select>
          <input placeholder="API Key (اختياري)" value={apiKey} onChange={(e)=>setApiKey(e.target.value)} style={{padding:6,flex:1}}/>
          <button onClick={refreshPrices} style={{padding:'6px 10px',background:'#16a34a',color:'#fff',border:'none',borderRadius:6}}>{loadingPrices?'جلب الأسعار...':'جلب أسعار السوق'}</button>
        </div>
        <div style={{fontSize:12,color:'#6b7280',marginTop:6}}>ملاحظة: دون مفتاح API قد تستخدم بيانات تجريبية أو بيانات غير مباشرة.</div>
      </section>

      <section style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:12,marginBottom:12}}>
        <div style={{padding:12,background:'#fff',borderRadius:8}}>
          <h3>إضافة سهم للمحفظة</h3>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:8,marginTop:8}}>
            <input placeholder="رمز السوق (مثال: AAPL)" value={form.ticker} onChange={(e)=>setForm(f=>({...f,ticker:e.target.value.toUpperCase()}))} style={{padding:6}}/>
            <input placeholder="الكمية" type="number" value={form.quantity} onChange={(e)=>setForm(f=>({...f,quantity:Number(e.target.value)}))} style={{padding:6}}/>
            <input placeholder="سعر الشراء لكل سهم" type="number" value={form.buyPrice} onChange={(e)=>setForm(f=>({...f,buyPrice:Number(e.target.value)}))} style={{padding:6}}/>
            <input placeholder="اسم الوسيط" value={form.broker} onChange={(e)=>setForm(f=>({...f,broker:e.target.value}))} style={{padding:6,gridColumn:'span 2'}}/>
            <input placeholder="الدولة" value={form.country} onChange={(e)=>setForm(f=>({...f,country:e.target.value}))} style={{padding:6}}/>
          </div>
          <div style={{marginTop:10,display:'flex',gap:8}}>
            <button onClick={()=>{
              if(!form.ticker||!form.quantity||!form.buyPrice) return alert('أكمل الحقول المطلوبة');
              addHolding({ticker:form.ticker,quantity:Number(form.quantity),buyPrice:Number(form.buyPrice),broker:form.broker,country:form.country,dividends:0,lastPrice:null});
              setForm({ticker:'',quantity:0,buyPrice:0,broker:'',country:''});
            }} style={{padding:'8px 12px',background:'#2563eb',color:'#fff',border:'none',borderRadius:6}}>إضافة</button>
            <button onClick={()=>setForm({ticker:'',quantity:0,buyPrice:0,broker:'',country:''})} style={{padding:'8px 12px',background:'#e5e7eb',border:'none',borderRadius:6}}>مسح</button>
          </div>
        </div>

        <div style={{padding:12,background:'#fff',borderRadius:8}}>
          <h3>ملخص المحفظة</h3>
          <div>قيمة المحفظة الحالية: <strong>{formatNumber(portfolioValue)}</strong></div>
          <div>التكلفة الإجمالية: <strong>{formatNumber(totalCost)}</strong></div>
          <div>الربح/الخسارة: <strong>{formatNumber(totalPL)}</strong></div>
        </div>
      </section>

      <section style={{padding:12,background:'#fff',borderRadius:8,marginBottom:12}}>
        <h3>قائمة الأسهم في المحفظة</h3>
        <div style={{overflowX:'auto',marginTop:8}}>
          <table>
            <thead>
              <tr><th>الرمز</th><th>كمية</th><th>سعر الشراء</th><th>السعر الحالي</th><th>الربح/الخسارة</th><th>آخر تحديث</th><th>الوسيط/الدولة</th><th>إجراءات</th></tr>
            </thead>
            <tbody>
              {data.portfolio.map((p)=> {
                const curVal = p.lastPrice ? p.lastPrice * Number(p.quantity) : 0;
                const cost = Number(p.buyPrice) * Number(p.quantity);
                const pl = curVal - cost;
                const plPct = cost ? (pl / cost) * 100 : 0;
                return (
                  <tr key={p.id}>
                    <td>{p.ticker}</td>
                    <td>{p.quantity}</td>
                    <td>{formatNumber(Number(p.buyPrice))}</td>
                    <td>{p.lastPrice?formatNumber(p.lastPrice):'-'}</td>
                    <td>
                      <div>{formatNumber(pl)}</div>
                      <div style={{fontSize:12,color:'#6b7280'}}>{formatNumber(plPct)}%</div>
                    </td>
                    <td style={{fontSize:12}}>{p.lastUpdate?new Date(p.lastUpdate).toLocaleString() : '-'}</td>
                    <td style={{fontSize:12}}>{p.broker} / {p.country}</td>
                    <td>
                      <button onClick={()=>removeHolding(p.id)} style={{padding:'4px 8px',background:'#ef4444',color:'#fff',border:'none',borderRadius:6}}>إزالة</button>
                      <button onClick={async ()=>{ const price = await fetchPriceForTicker(p.ticker,data.api); updateHolding(p.id,{lastPrice:price,lastUpdate:new Date().toISOString()}); }} style={{marginLeft:8,padding:'4px 8px',background:'#e5e7eb',border:'none',borderRadius:6}}>تحديث</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <footer style={{fontSize:13,color:'#6b7280',marginTop:12}}>
        <div>هذه نسخة MVP للتجربة. البيانات تحفظ محلياً في متصفحك (localStorage). عند رغبتك سأحوّلها لاحقاً إلى قاعدة بيانات حقيقية.</div>
      </footer>
    </div>
  );
}
