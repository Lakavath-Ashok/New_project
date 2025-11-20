 // app.js - vanilla JS using Leaflet
(() => {
  const BACKEND = 'http://localhost:8000'; // change if needed
  const POIS_ENDPOINT = `${BACKEND}/pois`;
  const ROUTE_ENDPOINT = `${BACKEND}/route`;

  // DOM
  const poiListEl = document.getElementById('poiList');
  const searchInput = document.getElementById('searchInput');
  const refreshBtn = document.getElementById('refreshBtn');
  const routeBtn = document.getElementById('routeBtn');
  const clearRouteBtn = document.getElementById('clearRouteBtn');
  const startText = document.getElementById('startText');
  const endText = document.getElementById('endText');

  // Map
  const map = L.map('map', {center:[12.9719,77.5946], zoom:17});
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom: 22, attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  let markers = [];
  let routeLayer = null;
  let startMarker = null;
  let endMarker = null;
  let startPoint = null;
  let endPoint = null;
  let poisCache = [];

  // sample fallback
  const SAMPLE_POIS = [
    {"id":1,"name":"Library","lat":12.9719,"lon":77.5946,"building":"Main","floor":"1"},
    {"id":2,"name":"Cafeteria","lat":12.9722,"lon":77.5940,"building":"South","floor":"G"},
    {"id":3,"name":"Auditorium","lat":12.9716,"lon":77.5952,"building":"East","floor":"1"},
    {"id":4,"name":"Admin Office","lat":12.9712,"lon":77.5942,"building":"Admin","floor":"2"}
  ];

  // helpers
  function saveFavorite(id){
    const fav = getFavorites();
    if(!fav.includes(id)){ fav.push(id); localStorage.setItem('campus_nav_fav', JSON.stringify(fav)); }
    renderPoiList(poisCache);
  }
  function removeFavorite(id){
    let fav = getFavorites();
    fav = fav.filter(x => x !== id);
    localStorage.setItem('campus_nav_fav', JSON.stringify(fav));
    renderPoiList(poisCache);
  }
  function getFavorites(){
    try {
      return JSON.parse(localStorage.getItem('campus_nav_fav') || '[]');
    } catch(e){ return [] }
  }

  function clearMarkers(){
    markers.forEach(m => map.removeLayer(m));
    markers = [];
  }

  function setStart(latlng, label){
    startPoint = latlng;
    startText.value = label || `${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`;
    if(startMarker) map.removeLayer(startMarker);
    startMarker = L.marker(latlng, {title:'Start', riseOnHover:true}).addTo(map).bindPopup('Start');
  }
  function setEnd(latlng, label){
    endPoint = latlng;
    endText.value = label || `${latlng.lat.toFixed(6)}, ${latlng.lng.toFixed(6)}`;
    if(endMarker) map.removeLayer(endMarker);
    endMarker = L.marker(latlng, {title:'End', riseOnHover:true}).addTo(map).bindPopup('End');
  }

  // draw POIs
  function renderPoiList(pois){
    poiListEl.innerHTML = '';
    const favs = getFavorites();
    pois.forEach(p => {
      const li = document.createElement('li');
      li.className = 'poi-item';
      li.innerHTML = `
        <div>
          <div style="font-weight:600">${escapeHtml(p.name)}</div>
          <div class="meta">${escapeHtml(p.building)} • floor ${escapeHtml(p.floor || '')}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">
          <button data-id="${p.id}" class="favBtn">${favs.includes(p.id) ? '★' : '☆'}</button>
          <button data-id="${p.id}" class="centerBtn">View</button>
        </div>
      `;
      poiListEl.appendChild(li);
    });

    // wire up buttons
    poiListEl.querySelectorAll('.centerBtn').forEach(b=>{
      b.addEventListener('click', (e)=>{
        const id = parseInt(e.currentTarget.dataset.id);
        const p = pois.find(x=>x.id===id);
        if(!p) return;
        map.setView([p.lat,p.lon], 19);
      });
    });
    poiListEl.querySelectorAll('.favBtn').forEach(b=>{
      b.addEventListener('click', (e)=>{
        const id = parseInt(e.currentTarget.dataset.id);
        const favs = getFavorites();
        if(favs.includes(id)) removeFavorite(id); else saveFavorite(id);
      });
    });
  }

  function escapeHtml(s){
    return String(s||'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function drawPoisOnMap(pois){
    clearMarkers();
    pois.forEach(p => {
      const m = L.marker([p.lat, p.lon]).addTo(map);
      const popupHtml = `
        <div style="font-weight:600">${escapeHtml(p.name)}</div>
        <div class="meta">${escapeHtml(p.building)} • floor ${escapeHtml(p.floor || '')}</div>
        <div style="margin-top:6px;display:flex;gap:6px">
          <button data-id="${p.id}" class="btn-set-start">Start</button>
          <button data-id="${p.id}" class="btn-set-end">End</button>
        </div>
      `;
      m.bindPopup(popupHtml);
      m.on('popupopen', () => {
        // attach event listeners to popup buttons
        document.querySelectorAll('.btn-set-start').forEach(btn=>{
          btn.onclick = () => {
            setStart({lat:p.lat, lng:p.lon}, p.name);
            map.closePopup();
          };
        });
        document.querySelectorAll('.btn-set-end').forEach(btn=>{
          btn.onclick = () => {
            setEnd({lat:p.lat, lng:p.lon}, p.name);
            map.closePopup();
          };
        });
      });
      markers.push(m);
    });
  }

  // fetch POIs
  async function loadPois(q){
    try {
      const url = q ? `${POIS_ENDPOINT}?q=${encodeURIComponent(q)}` : POIS_ENDPOINT;
      const res = await fetch(url);
      if(!res.ok) throw new Error('Bad response');
      const data = await res.json();
      // normalize lat/lon numbers
      const pois = data.map(p => ({...p, lat: Number(p.lat), lon: Number(p.lon)}));
      poisCache = pois;
      renderPoiList(pois);
      drawPoisOnMap(pois);
    } catch(err){
      console.warn('Failed to load POIs from backend, using sample data', err);
      poisCache = SAMPLE_POIS;
      renderPoiList(SAMPLE_POIS);
      drawPoisOnMap(SAMPLE_POIS);
    }
  }

  // search handling
  let searchTimer = null;
  searchInput.addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadPois(e.target.value.trim()), 300);
  });
  refreshBtn.addEventListener('click', () => { searchInput.value = ''; loadPois(); });

  // routing
  routeBtn.addEventListener('click', async () => {
    if(!startPoint || !endPoint){
      alert('Select both a start and an end point by clicking markers and choosing Start/End.');
      return;
    }
    // show loading state
    routeBtn.disabled = true; routeBtn.textContent = 'Routing…';
    try {
      const payload = { start: {lat: startPoint.lat, lon: startPoint.lng}, end: {lat: endPoint.lat, lon: endPoint.lng} };
      const res = await fetch(ROUTE_ENDPOINT, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify(payload)
      });
      if(!res.ok) throw new Error('Routing failed');
      const data = await res.json();
      // expect data.path = [[lat,lon], ...]
      const latlngs = (data.path||[]).map(p => [p[0], p[1]]);
      if(routeLayer) map.removeLayer(routeLayer);
      routeLayer = L.polyline(latlngs, {weight:5}).addTo(map);
      map.fitBounds(routeLayer.getBounds(), {padding:[50,50]});
      if(data.distance_m) alert(`Distance: ${(data.distance_m/1_000).toFixed(2)} km`);
    } catch(err){
      console.error(err);
      alert('Failed to compute route. Make sure backend /route is available and returns path array.');
    } finally {
      routeBtn.disabled = false; routeBtn.textContent = 'Route';
    }
  });

  clearRouteBtn.addEventListener('click', () => {
    if(routeLayer){ map.removeLayer(routeLayer); routeLayer = null; }
    if(startMarker){ map.removeLayer(startMarker); startMarker = null; startPoint = null; startText.value = ''; }
    if(endMarker){ map.removeLayer(endMarker); endMarker = null; endPoint = null; endText.value = ''; }
  });

  // initial
  loadPois();

  // helpful: allow clicking map to set start/end (shift-click toggles)
  map.on('click', (ev) => {
    // shiftKey = end; no modifier = start
    const latlng = ev.latlng;
    if(ev.originalEvent.shiftKey) setEnd(latlng);
    else setStart(latlng);
  });
})();

