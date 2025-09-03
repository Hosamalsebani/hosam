// js/main.js
// بسيط: فتح/إغلاق القائمة في الجوال + إرسال نموذج عبر mailto + إدارة العروض محليًا
(function(){
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.nav');
  if(toggle){
    toggle.addEventListener('click', ()=> {
      const shown = getComputedStyle(nav).display !== 'none';
      nav.style.display = shown ? 'none' : 'flex';
    });
  }

  // إدارة لوحة الإدارة
  const adminBtn = document.getElementById('admin-btn');
  const logoutBtn = document.getElementById('logout-btn');
  const loginModal = document.getElementById('login-modal');
  const loginClose = document.getElementById('login-close');
  const loginForm = document.getElementById('login-form');
  const modal = document.getElementById('admin-modal');
  const closeBtn = document.getElementById('modal-close');
  const form = document.getElementById('property-form');
  const clearAllBtn = document.getElementById('clear-all');

  // حالة الإدمن عبر Supabase Auth
  const ADMIN_KEY = 'alfazea_is_admin_v1';
  function isAdmin(){ return localStorage.getItem(ADMIN_KEY) === '1'; }
  function setAdmin(v){ localStorage.setItem(ADMIN_KEY, v ? '1':'0'); syncAdminUI(); }
  function isAllowedEmail(email){
    const list = Array.isArray(window.ADMIN_EMAILS)? window.ADMIN_EMAILS : [];
    return !!email && list.map(s=>String(s).toLowerCase().trim()).includes(String(email).toLowerCase().trim());
  }
  function syncAdminUI(){
    document.querySelectorAll('.admin-only').forEach(el=>{
      el.style.display = isAdmin() ? '' : 'none';
    });
    if(logoutBtn) logoutBtn.style.display = isAdmin() ? '' : 'none';
  }

  function openModal(){ modal.setAttribute('aria-hidden','false'); }
  function closeModal(){ modal.setAttribute('aria-hidden','true'); }

  adminBtn && adminBtn.addEventListener('click', ()=>{
    if(isAdmin()) { openModal(); }
    else { loginModal.setAttribute('aria-hidden','false'); }
  });
  closeBtn && closeBtn.addEventListener('click', closeModal);
  modal && modal.addEventListener('click', (e)=>{ if(e.target === modal) closeModal(); });

  // تسجيل الدخول عبر Supabase (OTP email link)
  loginClose && loginClose.addEventListener('click', ()=> loginModal.setAttribute('aria-hidden','true'));
  loginModal && loginModal.addEventListener('click', (e)=>{ if(e.target === loginModal) loginModal.setAttribute('aria-hidden','true'); });
  loginForm && loginForm.addEventListener('submit', async (e)=>{
    e.preventDefault();
    if(!supabase){ alert('خدمة الدخول غير مفعّلة'); return; }
    const email = new FormData(loginForm).get('email');
    const redirectTo = window.location.origin + window.location.pathname + '#auth';
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo }});
    if(error){ alert('تعذر إرسال رابط الدخول'); return; }
    alert('تم إرسال رابط الدخول. سيتم منح صلاحية الإدارة فقط إذا كان بريدك ضمن القائمة المسموح بها.');
  });
  logoutBtn && logoutBtn.addEventListener('click', async ()=>{ 
    try{ if(supabase) await supabase.auth.signOut(); }catch{}
    setAdmin(false); 
    alert('تم تسجيل الخروج'); 
  });

  // مزامنة الواجهة عند التحميل
  syncAdminUI();

  // Supabase client (optional)
  const supabase = (window.supabase && window.SUPABASE_URL)
    ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY)
    : null;

  // تفعيل حالة الإدمن بناءً على جلسة Supabase
  if(supabase){
    supabase.auth.getSession().then(({ data })=>{
      const email = data?.session?.user?.email;
      setAdmin(isAllowedEmail(email));
    });
    supabase.auth.onAuthStateChange((_event, session)=>{
      const email = session?.user?.email;
      setAdmin(isAllowedEmail(email));
      // إغلاق نافذة تسجيل الدخول بعد العودة من البريد
      if(session && location.hash === '#auth'){
        loginModal && loginModal.setAttribute('aria-hidden','true');
      }
    });
  }

  // Local fallback key
  const KEY = 'alfazea_properties_v1';

  // Local storage helpers (backward compatibility)
  function loadProps(){
    try{ return JSON.parse(localStorage.getItem(KEY) || '[]'); }catch{ return []; }
  }
  function saveProps(list){
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  async function dbFetchProps(){
    if(!supabase){
      try{ return JSON.parse(localStorage.getItem(KEY) || '[]'); }catch{ return []; }
    }
    const { data, error } = await supabase
      .from('properties')
      .select('*')
      .order('created_at', { ascending: false });
    if(error){ console.error(error); return []; }
    return data || [];
  }
  async function dbAddProp(p){
    if(!supabase){
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      arr.unshift(p);
      localStorage.setItem(KEY, JSON.stringify(arr));
      return { error: null };
    }
    // منع الكتابة إذا لم يكن المستخدم إدمن
    if(!isAdmin()) return { error: { message: 'not_authorized' } };
    const row = {
      title: p.title || null,
      location: p.location || null,
      price: p.price || null,
      image: p.image || null,
      area: p.area || null,
      features: p.features || null,
      description: p.description || null,
      beds: p.beds ? Number(p.beds) : null,
      type: p.type || null,
      status: p.status || null,
      lat: p.lat ? Number(p.lat) : null,
      lng: p.lng ? Number(p.lng) : null,
      images: p.images || null,
      videos: p.videos || null
    };
    const { error } = await supabase.from('properties').insert([row]);
    return { error };
  }
  async function dbDeleteProp(id){
    if(!supabase){
      const arr = JSON.parse(localStorage.getItem(KEY) || '[]');
      const i = arr.findIndex(x => x._id === id || x.id === id);
      if(i>=0){ arr.splice(i,1); localStorage.setItem(KEY, JSON.stringify(arr)); }
      return { error: null };
    }
    // منع الحذف إذا لم يكن المستخدم إدمن
    if(!isAdmin()) return { error: { message: 'not_authorized' } };
    const { error } = await supabase.from('properties').delete().eq('id', id);
    return { error };
  }

  // رسم البطاقات
  const listEl = document.getElementById('properties-list');
  const filtersForm = document.getElementById('filters-form');
  const applyBtn = document.getElementById('apply-filters');
  const resetBtn = document.getElementById('reset-filters');
  const sortSelect = document.getElementById('sort-select');
  const viewGridBtn = document.getElementById('view-grid');
  const viewListBtn = document.getElementById('view-list');
  const toggleMap = document.getElementById('toggle-map');
  const mapEl = document.getElementById('map');

  // Location popover wiring (city)
  try{
    const cityInput = document.querySelector('input[name="city"]');
    const cityLabel = cityInput?.closest('label');
    if(cityInput && cityLabel){
      // Inject button + popover if missing
      if(!cityLabel.querySelector('#city-picker-btn')){
        const wrap = document.createElement('div');
        wrap.className = 'input-with-btn';
        cityInput.replaceWith(wrap);
        wrap.appendChild(cityInput);
        const btn = document.createElement('button');
        btn.type='button'; btn.id='city-picker-btn'; btn.className='btn-secondary btn-sm'; btn.textContent='اختيار';
        btn.setAttribute('aria-haspopup','true'); btn.setAttribute('aria-expanded','false');
        wrap.appendChild(btn);
        const pop = document.createElement('div');
        pop.id='city-popover'; pop.className='popover'; pop.hidden=true;
        pop.innerHTML = '<input class="pop-search" type="text" placeholder="ابحث عن مدينة/منطقة..." />\n<ul class="pop-list" id="city-list"></ul>';
        cityLabel.appendChild(pop);

        const candidates = [
          'طرابلس - سوق الجمعة','طرابلس - تاجوراء','طرابلس - جنزور','بنغازي - الكويفية','مصراتة - الزاوية','الزاوية','سبها','زليتن','الخمس','درنة','البيضاء','طبرق'
        ];
        const list = pop.querySelector('#city-list');
        const search = pop.querySelector('.pop-search');
        function renderList(q=''){
          const qn = q.trim();
          const items = candidates.filter(c=> !qn || c.includes(qn));
          list.innerHTML = items.map(c=>`<li data-val="${c}">${c}</li>`).join('') || '<li style="color:var(--muted)">لا نتائج</li>';
        }
        renderList();
        search.addEventListener('input', ()=>renderList(search.value));
        list.addEventListener('click', (e)=>{
          const li = e.target.closest('li[data-val]'); if(!li) return;
          cityInput.value = li.dataset.val; pop.hidden=true; btn.setAttribute('aria-expanded','false');
          applyBtn?.click();
        });
        btn.addEventListener('click', ()=>{
          const now = pop.hidden; pop.hidden = !now; btn.setAttribute('aria-expanded', String(now));
          if(!pop.hidden){
            setTimeout(()=>search.focus(),0);
          }
        });
        document.addEventListener('click', (e)=>{
          if(pop.hidden) return; if(e.target===pop || e.target===btn || pop.contains(e.target)) return;
          pop.hidden = true; btn.setAttribute('aria-expanded','false');
        });
      }
    }
  }catch{}
  // أضف خيار تنبيه عند إضافة عقار جديد داخل شريط الفلاتر إن لم يكن موجودًا
  try{
    const filtersActions = document.querySelector('#properties .filters-actions');
    if(filtersActions && !document.getElementById('notify-new')){
      const label = document.createElement('label');
      label.className = 'subtitle';
      label.style.marginInlineStart = '12px';
      label.innerHTML = '<input type="checkbox" id="notify-new" /> تنبيه عند إضافة عقار جديد';
      filtersActions.appendChild(label);
    }
  }catch{}
  function parseList(value){
    return String(value||'')
      .split(',')
      .map(s=>s.trim())
      .filter(Boolean);
  }

  function normalizeNumberLike(s){
    if(s==null) return null; const n = String(s).replace(/[^\d.]/g,''); return n?Number(n):null;
  }
  function applyFiltersTo(data){
    if(!filtersForm) return data; const fd = new FormData(filtersForm); const f = Object.fromEntries(fd.entries());
    return data.filter(p=>{
      const inCity = !f.city || (p.location||'').includes(f.city);
      const inDistrict = !f.district || (p.location||'').includes(f.district);
      const typeOk = !f.type || (p.type===f.type);
      const priceVal = normalizeNumberLike(p.price);
      const priceMinOk = !f.priceMin || (priceVal!=null && priceVal >= Number(f.priceMin));
      const priceMaxOk = !f.priceMax || (priceVal!=null && priceVal <= Number(f.priceMax));
      const areaVal = normalizeNumberLike(p.area);
      const areaMinOk = !f.areaMin || (areaVal!=null && areaVal >= Number(f.areaMin));
      const areaMaxOk = !f.areaMax || (areaVal!=null && areaVal <= Number(f.areaMax));
      const bedsOk = !f.beds || (String(p.features||'').match(/\d+/) && Number((String(p.features).match(/\d+/)||[])[0]) >= Number(f.beds));
      const statusOk = !f.status || (p.status===f.status);
      return inCity && inDistrict && typeOk && priceMinOk && priceMaxOk && areaMinOk && areaMaxOk && bedsOk && statusOk;
    });
  }
  function sortData(data){
    if(!sortSelect) return data; const s = sortSelect.value;
    const byPrice = d=> normalizeNumberLike(d.price) ?? 0;
    const byArea = d=> normalizeNumberLike(d.area) ?? 0;
    const byNewest = d=> d._ts ?? 0;
    const arr = [...data];
    if(s==='price_asc') arr.sort((a,b)=> byPrice(a)-byPrice(b));
    else if(s==='price_desc') arr.sort((a,b)=> byPrice(b)-byPrice(a));
    else if(s==='area_desc') arr.sort((a,b)=> byArea(b)-byArea(a));
    else arr.sort((a,b)=> byNewest(b)-byNewest(a));
    return arr;
  }
  function setViewMode(listEl, mode){
    listEl.classList.toggle('cards-3', mode==='grid');
    listEl.classList.toggle('cards-1', mode==='list');
    [...listEl.children].forEach(card=> card.classList.toggle('list', mode==='list'));
    localStorage.setItem('alfazea_view_mode', mode);
  }
  async function render(){
    let data = await dbFetchProps();
    data = data.map(d=> ({...d, _id: d.id || d._id || `${d.title}|${d.location}|${d.price}`, _ts: d._ts || Date.now()}));
    data = applyFiltersTo(data);
    data = sortData(data);
    // تنبيه تغيّر الأسعار (محلي)
    try{
      const seenKey='alfazea_seen_prices_v1';
      const notifyNewFlag = localStorage.getItem('alfazea_notify_new')==='1';
      const seen = JSON.parse(localStorage.getItem(seenKey) || '{}');
      data.forEach(p=>{
        if(!p._id) return;
        const prev = seen[p._id];
        if(prev!=null && prev!==p.price && notifyNewFlag && 'Notification' in window){
          if(Notification.permission==='granted') new Notification('تغيّر سعر عقار', { body: `${p.title||''}: ${prev} → ${p.price}` });
          else if(Notification.permission!=='denied') Notification.requestPermission();
        }
        seen[p._id]=p.price;
      });
      localStorage.setItem(seenKey, JSON.stringify(seen));
    }catch{}
    // مفضلات المستخدم
    const favs = new Set(JSON.parse(localStorage.getItem('alfazea_favs_v1') || '[]'));
    listEl.innerHTML = data.map((p,idx)=> {
      const images = parseList(p.images);
      const videos = parseList(p.videos);
      const firstImage = p.image && !images.length ? [p.image] : [];
      const media = [...firstImage, ...images, ...videos];

      const slides = media.map((m,i)=>{
        const isVideo = /\.mp4($|\?|#)|youtu\.be|youtube\.com/.test(m);
        if(/youtu\.be|youtube\.com/.test(m)){
          const u = new URL(m, window.location.href);
          let id = u.searchParams.get('v');
          if(!id && u.hostname==='youtu.be') id = u.pathname.slice(1);
          return `<div class="media-slide ${i===0?'active':''}">
            <iframe width="100%" height="100%" src="https://www.youtube.com/embed/${id}" title="YouTube video" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
          </div>`;
        }
        if(isVideo){
          return `<div class="media-slide ${i===0?'active':''}"><video src="${m}" controls></video></div>`;
        }
        return `<div class="media-slide ${i===0?'active':''}"><img src="${m}" alt="property media"></div>`;
      }).join('');

      const dots = media.map((_,i)=> `<span class="media-dot ${i===0?'active':''}" data-i="${i}"></span>`).join('');

      return `
      <article class="property" data-idx="${idx}">
        <div class="property-media" data-count="${media.length}">
          ${slides}
          ${media.length>1?`<button class="media-nav media-prev" data-action="prev">‹</button>
          <button class="media-nav media-next" data-action="next">›</button>
          <div class="media-dots">${dots}</div>`:''}
        </div>
        <div class="property-body">
          <h3>${p.title || ''}</h3>
          <ul class="prop-features">
            ${p.area ? `<li>${p.area}</li>`:''}
            ${p.features ? `<li>${p.features}</li>`:''}
            ${p.location ? `<li>${p.location}</li>`:''}
          </ul>
          <div class="prop-meta">
            <span class="price">${p.price || ''}</span>
            <div class="actions">
              <button class="icon-btn share" data-action="share" title="مشاركة">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/></svg>
                <span>مشاركة</span>
              </button>
              <button class="icon-btn fav ${favs.has(p._id)?'active':''}" data-action="fav" title="حفظ">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 1 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z"/></svg>
                <span>حفظ</span>
              </button>
              <button class="link" data-action="details">تفاصيل العقار</button>
              <button class="btn-secondary btn-sm admin-only" data-action="del" title="حذف">حذف</button>
            </div>
          </div>
        </div>
      </article>`;
    }).join('');

    // فعّل السلايدر
    listEl.querySelectorAll('.property-media').forEach(initMediaSlider);
    syncAdminUI();

    // خريطة Leaflet
    if(toggleMap && mapEl){
      if(toggleMap.checked){
        mapEl.hidden = false;
        ensureMapDrawn(data);
      } else {
        mapEl.hidden = true;
      }
    }
  }

  let map, markersLayer;
  function ensureMapDrawn(data){
    if(!window.L) return; // Leaflet not loaded
    if(!map){
      map = L.map('map', { scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
    }
    if(markersLayer){ markersLayer.clearLayers(); } else { markersLayer = L.layerGroup().addTo(map); }

    const pts = [];
    data.forEach((p,idx)=>{
      const lat = Number(p.lat), lng = Number(p.lng);
      if(!isNaN(lat) && !isNaN(lng)){
        const m = L.marker([lat,lng]).addTo(markersLayer);
        m.bindPopup(`<strong>${p.title||''}</strong><br>${p.location||''}<br>${p.price||''}`);
        pts.push([lat,lng]);
      }
    });
    if(pts.length){ map.fitBounds(pts, { padding: [30,30] }); } else { map.setView([32.8872,13.1913], 11); }
  }

  // وضع العرض
  const savedView = localStorage.getItem('alfazea_view_mode') || 'grid';
  setViewMode(listEl, savedView);
  viewGridBtn && viewGridBtn.addEventListener('click', ()=>{ setViewMode(listEl,'grid'); });
  viewListBtn && viewListBtn.addEventListener('click', ()=>{ setViewMode(listEl,'list'); });

  // تطبيق/تصفير الفلاتر
  applyBtn && applyBtn.addEventListener('click', render);
  resetBtn && resetBtn.addEventListener('click', ()=>{ filtersForm.reset(); render(); });
  if(toggleMap){ toggleMap.addEventListener('change', render); }

  // Filters modal (mobile)
  try{
    const propsSection = document.querySelector('#properties');
    const openBtn = document.getElementById('open-filters');
    const filters = document.getElementById('filters-form');
    let modal = document.getElementById('filters-modal');
    const modalBody = document.getElementById('filters-modal-body');
    const filtersClose = document.getElementById('filters-close');
    const filtersApply = document.getElementById('filters-apply');
    const filtersReset = document.getElementById('filters-reset');

    // If modal markup not present, create it once
    if(!modal){
      const wrap = document.createElement('div');
      wrap.innerHTML = `
      <div id="filters-modal" class="modal" aria-hidden="true">
        <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="filters-title">
          <div class="modal-header">
            <h3 id="filters-title">فلترة النتائج</h3>
            <button id="filters-close" class="btn-secondary">إغلاق</button>
          </div>
          <div class="modal-body">
            <div id="filters-modal-body"></div>
            <div class="modal-actions">
              <button id="filters-apply" class="btn-primary">تطبيق</button>
              <button id="filters-reset" class="btn-outline">إعادة تعيين</button>
            </div>
          </div>
        </div>
      </div>`;
      document.body.appendChild(wrap.firstElementChild);
      modal = document.getElementById('filters-modal');
    }

    function isMobile(){ return window.matchMedia('(max-width: 640px)').matches; }
    function openFilters(){
      if(!isMobile()) return; if(!filters || !modal) return;
      const body = document.getElementById('filters-modal-body');
      if(body && !body.contains(filters)) body.appendChild(filters);
      modal.setAttribute('aria-hidden','false');
    }
    function closeFilters(){ modal?.setAttribute('aria-hidden','true'); }

    // Insert open button if not exists
    if(propsSection && !document.getElementById('open-filters')){
      const header = document.createElement('div');
      header.className = 'filters-header';
      header.innerHTML = '<button type="button" id="open-filters" class="btn-secondary only-mobile">فلترة حسب</button>';
      propsSection.querySelector('.container')?.insertBefore(header, propsSection.querySelector('form.filters-bar'));
    }

    const openBtnNow = document.getElementById('open-filters');
    openBtnNow?.addEventListener('click', openFilters);
    document.getElementById('filters-close')?.addEventListener('click', closeFilters);
    modal?.addEventListener('click', (e)=>{ if(e.target===modal) closeFilters(); });
    document.getElementById('filters-apply')?.addEventListener('click', ()=>{ closeFilters(); render(); });
    document.getElementById('filters-reset')?.addEventListener('click', ()=>{ filters?.reset(); });

    // Keep filters inline on desktop
    window.addEventListener('resize', ()=>{
      if(!filters) return;
      if(!isMobile()){
        const container = document.querySelector('#properties .container');
        const ref = container?.querySelector('.map-wrap');
        const currentParent = filters.parentElement;
        if(currentParent && currentParent.id==='filters-modal-body'){
          // return filters to container before map
          container?.insertBefore(filters, ref || container.firstChild);
        }
      }
    });
  }catch{}

  // تفعيل خيار تنبيه العقارات الجديدة (إن وجد في الواجهة)
  const notifyNew = document.getElementById('notify-new');
  if(notifyNew){
    // مزامنة الحالة
    notifyNew.checked = localStorage.getItem('alfazea_notify_new') === '1';
    notifyNew.addEventListener('change', ()=>{
      const v = notifyNew.checked ? '1':'0';
      localStorage.setItem('alfazea_notify_new', v);
      if(v==='1' && 'Notification' in window && Notification.permission !== 'granted'){
        Notification.requestPermission();
      }
    });
  }

  function initMediaSlider(wrapper){
    const slides = [...wrapper.querySelectorAll('.media-slide')];
    if(slides.length<=1) return;
    let i=0;
    const dots = wrapper.querySelectorAll('.media-dot');

    function show(idx){
      i=(idx+slides.length)%slides.length;
      slides.forEach((s,k)=>s.classList.toggle('active',k===i));
      dots.forEach((d,k)=>d.classList.toggle('active',k===i));
    }
    wrapper.addEventListener('click', (e)=>{
      const a = e.target.closest('[data-action]');
      if(!a) return;
      if(a.dataset.action==='prev') show(i-1);
      if(a.dataset.action==='next') show(i+1);
    });
    dots.forEach((d,k)=> d.addEventListener('click', ()=>show(k)) );
  }

  // تعامل مع أزرار البطاقة
  listEl && listEl.addEventListener('click', async (e)=>{
    const actionBtn = e.target.closest('[data-action]');
    if(!actionBtn) return;
    const card = actionBtn.closest('.property');
    const idx = Number(card.dataset.idx);
    const dataNow = await dbFetchProps();
    const p = dataNow[idx];

    if(actionBtn.dataset.action === 'del'){
      const ok = confirm('تأكيد حذف العرض؟');
      if(!ok) return;
      const id = p.id || p._id;
      const { error } = await dbDeleteProp(id);
      if(error){ alert('حدث خطأ أثناء الحذف'); return; }
      render();
      return;
    }

    if(actionBtn.dataset.action === 'share'){
      const shareData = {
        title: p.title || 'عرض عقاري',
        text: `${p.title||''} - ${p.price||''} - ${p.location||''}`.trim(),
        url: location.href.split('#')[0]
      };
      if(navigator.share){
        try{ await navigator.share(shareData); }catch{}
      } else {
        const msg = encodeURIComponent(`${shareData.title}\n${shareData.text}\n${shareData.url}`);
        window.open(`https://wa.me/?text=${msg}`, '_blank');
      }
      return;
    }

    if(actionBtn.dataset.action === 'fav'){
      const FKEY = 'alfazea_favs_v1';
      const favs = new Set(JSON.parse(localStorage.getItem(FKEY) || '[]'));
      const id = p._id || `${p.title}|${p.location}|${p.price}`;
      if(favs.has(id)) favs.delete(id); else favs.add(id);
      localStorage.setItem(FKEY, JSON.stringify([...favs]));
      actionBtn.classList.toggle('active');
      return;
    }

    if(actionBtn.dataset.action === 'details'){
      openDetailsModal(p);
      return;
    }
  });

  // إضافة عبر النموذج
  form && form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    const p = Object.fromEntries(fd.entries());
    // أضف إلى القاعدة أو محليًا
    const { error } = await dbAddProp(p);
    if(error){ alert('حدث خطأ أثناء الإضافة'); return; }
    form.reset();
    closeModal();
    render();
    // تنبيه المستخدم إذا مفعل
    const notify = localStorage.getItem('alfazea_notify_new') === '1';
    if(notify && 'Notification' in window){
      if(Notification.permission === 'granted') new Notification('تم إضافة عقار جديد', { body: p.title||'' });
      else if(Notification.permission !== 'denied') Notification.requestPermission();
    }
  });

  clearAllBtn && clearAllBtn.addEventListener('click', async ()=>{
    if(!confirm('تأكيد حذف جميع العروض؟')) return;
    if(supabase){
      // حذف كل السجلات من Supabase (تحذير: يمسح الجدول)
      const { error } = await supabase.from('properties').delete().neq('id', '00000000-0000-0000-0000-000000000000');
      if(error){ alert('تعذر حذف جميع العروض'); return; }
    } else {
      localStorage.setItem(KEY, JSON.stringify([]));
    }
    render();
  });

  // إضافة بيانات أولية إن لم توجد
  if(loadProps().length === 0){
    saveProps([
      {
        title:'قطعة أرض - طرابلس (سوق الجمعة)',
        location:'طرابلس - سوق الجمعة',
        price:'حسب السوم',
        image:'https://images.unsplash.com/photo-1560518883-ce09059eeffa?q=80&w=1200&auto=format&fit=crop',
        area:'600 م²',
        features:'زاوية | قرب الخدمات',
        type:'بيع'
      },
      {
        title:'منزل طابقين - بنغازي (الكويفية)',
        location:'بنغازي - الكويفية',
        price:'650,000 د.ل',
        image:'https://images.unsplash.com/photo-1600585154340-1e4ce9a4c0f1?q=80&w=1200&auto=format&fit=crop',
        area:'320 م²',
        features:'3 غرف | 2 حمام | موقف',
        type:'بيع'
      },
      {
        title:'شقة تمليك - مصراتة (الزاوية)',
        location:'مصراتة - الزاوية',
        price:'350,000 د.ل',
        image:'https://images.unsplash.com/photo-1507089947368-19c1da9775ae?q=80&w=1200&auto=format&fit=crop',
        area:'140 م²',
        features:'مصعد | مؤثثة جزئياً',
        type:'بيع'
      }
    ]);
  }

  // Realtime: تحديث تلقائي عند أي تغيير في جدول properties
  if(supabase){
    try{
      const channel = supabase.channel('realtime:properties');
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'properties' }, () => {
        render();
      });
      channel.subscribe();
    }catch(e){ console.warn('Realtime subscribe failed', e); }
  }

  render();

  // تفاصيل العقار: عرض كامل داخل مودال مستقل
  const detailsModal = document.getElementById('details-modal');
  const detailsClose = document.getElementById('details-close');
  const detailsBody = document.getElementById('details-body');

  function closeDetails(){ detailsModal && detailsModal.setAttribute('aria-hidden','true'); }
  detailsClose && detailsClose.addEventListener('click', closeDetails);
  detailsModal && detailsModal.addEventListener('click', (e)=>{ if(e.target === detailsModal) closeDetails(); });

  window.openDetailsModal = function(p){
    if(!detailsModal || !detailsBody){ return; }
    const images = parseList(p.images);
    const firstImage = p.image && !images.length ? [p.image] : [];
    const videos = parseList(p.videos);
    const media = [...firstImage, ...images, ...videos];

    const mediaHtml = media.length ? `
      <div class="details-media">
        ${media.map(m=>{
          const isVideo = /\.mp4($|\?|#)|youtu\.be|youtube\.com/.test(m);
          if(/youtu\.be|youtube\.com/.test(m)){
            try{
              const u = new URL(m, window.location.href);
              let id = u.searchParams.get('v');
              if(!id && u.hostname==='youtu.be') id = u.pathname.slice(1);
              return `<div class="media-item"><iframe width="100%" height="360" src="https://www.youtube.com/embed/${id}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`;
            }catch{ return ''; }
          }
          if(isVideo){
            return `<div class="media-item"><video src="${m}" controls></video></div>`;
          }
          return `<div class="media-item"><img src="${m}" alt="media"/></div>`;
        }).join('')}
      </div>
    ` : '';

    detailsBody.innerHTML = `
      <div class="details-header">
        <h4>${p.title||''}</h4>
        <div class="price">${p.price||''}</div>
        <div class="loc">${p.location||''}</div>
      </div>
      ${mediaHtml}
      <div class="details-grid">
        ${p.area?`<div><strong>المساحة:</strong> ${p.area}</div>`:''}
        ${p.features?`<div><strong>المواصفات:</strong> ${p.features}</div>`:''}
        ${p.description?`<div><strong>الوصف:</strong><br/> ${p.description}</div>`:''}
        ${p.status?`<div><strong>الحالة:</strong> ${p.status}</div>`:''}
        ${p.type?`<div><strong>نوع العرض:</strong> ${p.type}</div>`:''}
        ${p.beds?`<div><strong>الغرف:</strong> ${p.beds}</div>`:''}
        ${(p.lat && p.lng)?`<div><strong>الإحداثيات:</strong> ${p.lat}, ${p.lng}</div>`:''}
      </div>
      ${ (p.lat && p.lng) ? `<div id="details-map" style="height:260px;border-radius:12px;overflow:hidden"></div>`:''}
    `;

    // خريطة مصغرة في التفاصيل
    if(window.L && p.lat && p.lng){
      setTimeout(()=>{
        try{
          const map = L.map('details-map');
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
          const lat = Number(p.lat), lng = Number(p.lng);
          const marker = L.marker([lat,lng]).addTo(map);
          marker.bindPopup(p.title||'');
          map.setView([lat,lng], 13);
        }catch{}
      },50);
    }

    detailsModal.setAttribute('aria-hidden','false');
  }
})();

function sendMailto(e){
  e.preventDefault();
  const form = e.target;
  const name = form.name.value.trim();
  const phone = form.phone.value.trim();
  const type = form.type.value;
  const msg = form.message.value.trim();
  const subject = encodeURIComponent(`طلب ${type} - ${name}`);
  const body = encodeURIComponent(`الاسم: ${name}\nالجوال: ${phone}\nالنوع: ${type}\n\n${msg}`);
  // عدل البريد هنا
  window.location.href = `mailto:EBestate@gmail.com?subject=${subject}&body=${body}`;
  return false;
}