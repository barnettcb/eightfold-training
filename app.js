
(function(){
  const D = window.SEP_DATA;
  const el = (id)=>document.getElementById(id);

  function navTo(route){
    location.hash = route;
  }

  function currentRoute(){
    return (location.hash || "#home").slice(1);
  }

  function setActiveNav(route){
    document.querySelectorAll(".bottomnav a").forEach(a=>{
      a.style.opacity = (a.getAttribute("data-route")===route) ? "1" : "0.65";
    });
  }

  function esc(s){ return (s||"").replace(/[&<>"]/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c])); }
  
  function playBell(kind){
    // Offline "singing bowl" style bell using WebAudio (no external files).
    // kind: "start" | "mark" | "end"
    try{
      const enabled = (localStorage.getItem('sep_bells') ?? 'on') === 'on';
      if(!enabled) return;
    }catch(e){}

    try{
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if(!AudioCtx) return;
      const ctx = (window.__sep_audio_ctx) ? window.__sep_audio_ctx : (window.__sep_audio_ctx = new AudioCtx());
      const now = ctx.currentTime;

      // Master chain
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      const total = (kind==="end") ? 3.2 : (kind==="start" ? 2.6 : 2.2);
      master.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
      master.gain.exponentialRampToValueAtTime(0.0001, now + total);

      // Tone shaping
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(4500, now);
      lp.Q.setValueAtTime(0.7, now);

      // Subtle room tail via delay feedback
      const delay = ctx.createDelay();
      delay.delayTime.setValueAtTime(0.12, now);
      const fb = ctx.createGain();
      fb.gain.setValueAtTime(0.28, now);
      delay.connect(fb);
      fb.connect(delay);

      const wet = ctx.createGain();
      wet.gain.setValueAtTime(0.35, now);
      const dry = ctx.createGain();
      dry.gain.setValueAtTime(0.85, now);

      lp.connect(dry);
      lp.connect(delay);
      delay.connect(wet);
      dry.connect(master);
      wet.connect(master);
      master.connect(ctx.destination);

      function partial(freq, t0, a, attack, decay){
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(a, t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + decay);
        o.connect(g);
        g.connect(lp);
        o.start(t0);
        o.stop(t0 + decay + 0.1);
      }

      const base = (kind==="start") ? 432 : (kind==="mark" ? 440 : 396);
      const t0 = now;

      partial(base*0.5, t0, 0.07, 0.05, total*1.05);
      partial(base*1.0, t0, 0.14, 0.03, total*1.00);
      partial(base*2.1, t0, 0.10, 0.03, total*0.90);
      partial(base*3.0, t0, 0.08, 0.03, total*0.85);
      partial(base*4.2, t0, 0.06, 0.03, total*0.80);
      partial(base*5.4, t0, 0.04, 0.03, total*0.75);

      // Soft strike noise
      const noiseDur = 0.06;
      const bufferSize = Math.floor(ctx.sampleRate * noiseDur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const chan = buffer.getChannelData(0);
      for(let i=0;i<bufferSize;i++){
        chan[i] = (Math.random()*2-1) * (1 - i/bufferSize);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.exponentialRampToValueAtTime(kind==="end" ? 0.06 : 0.045, now + 0.005);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + noiseDur);
      const nlp = ctx.createBiquadFilter();
      nlp.type = "bandpass";
      nlp.frequency.setValueAtTime(1800, now);
      nlp.Q.setValueAtTime(0.9, now);
      noise.connect(ng);
      ng.connect(nlp);
      nlp.connect(lp);
      noise.start(now);
      noise.stop(now + noiseDur + 0.02);

      if(kind==="end"){
        const t1 = now + 0.45;
        partial(base*1.0, t1, 0.10, 0.03, total*0.75);
        partial(base*2.1, t1, 0.07, 0.03, total*0.70);
        partial(base*3.0, t1, 0.05, 0.03, total*0.65);
      }
    }catch(e){ /* ignore */ }
  }


  // Practice helpers
  let timer=null, seq=null;

  function stopTimer(){
    if(timer) clearInterval(timer);
    timer=null; seq=null;
    const ts = el("tStatus"); if(ts) ts.textContent="Idle";
  }

  
  function startSequence(){
    stopTimer();
    // Ensure audio is allowed (some browsers require a user gesture; button click qualifies).
    playBell("start");
    seq = [
      {label:"Recitation/Intention (2:00)", seconds:120},
      {label:"Breath (10:00)", seconds:600},
      {label:"Body scan (5:00)", seconds:300},
      {label:"Inquiry (3:00)", seconds:180},
    ];
    let i=0, remaining=seq[0].seconds;
    const ts = el("tStatus");
    ts.textContent = seq[0].label + " — " + remaining + "s";
    timer=setInterval(()=>{
      remaining--;
      if(remaining<=0){
        // segment finished
        i++;
        if(i>=seq.length){
          clearInterval(timer); timer=null;
          ts.textContent="Complete";
          playBell("end");
          return;
        }
        playBell("mark"); // segment transition bell
        remaining=seq[i].seconds;
      }
      ts.textContent = seq[i].label + " — " + remaining + "s";
    },1000);
  }


  function saveLog(entry){
    const key="sep_logs_v3";
    const arr = JSON.parse(localStorage.getItem(key)||"[]");
    arr.push(entry);
    localStorage.setItem(key, JSON.stringify(arr));
  }

  function getLogs(){
    const key="sep_logs_v3";
    return JSON.parse(localStorage.getItem(key)||"[]");
  }

  // Views
  function viewHome(){
    setActiveNav("home");
    el("app").innerHTML = `
      <div class="card">
        <h1>Secular Eightfold Path</h1>
        <p class="muted">Fast, tablet-friendly, offline course. One program. One flow.</p>
        <div class="grid2">
          <div class="card">
            <h2>Start here</h2>
            <p>Use <strong>Practice</strong> daily (recitations + prompts + timer + quick log in one place).</p>
            <div class="row">
              <a class="btn" href="#practice">Open Practice</a>
              <a class="btn secondary" href="#book">Open Book</a>
              <a class="btn secondary" href="#weeks">Browse Weeks</a>
            </div>
          </div>
          <div class="card">
            <h2>What you’re training</h2>
            <ul>
              <li>Emotional clarity (body-first labeling)</li>
              <li>Less defensiveness and shorter fights</li>
              <li>Less rumination and health anxiety spirals</li>
              <li>Secular ethics: integrity + repair</li>
            </ul>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Daily template (20 minutes)</h2>
        <ol>
          <li>Recitation (1–2 min, optional)</li>
          <li>Breath (10 min)</li>
          <li>Body scan (5 min)</li>
          <li>Inquiry (3–4 min): sensation → tone → family/unclear → need sentence</li>
        </ol>
        <p class="muted">If you blank: stop searching → pick one region → label tone → “unclear” → 3 breaths.</p>
      </div>
    `;
  }

  function viewWeeks(){
    setActiveNav("weeks");
    const list = D.weeks.map(w=>`
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <div>
            <h2 style="margin:0">${esc(w.title)}</h2>
            <div class="muted">${esc(w.desc)}</div>
          </div>
          <div class="row">
            <a class="btn secondary" href="#week/${w.week}">Open</a>
            <a class="btn" href="#practice?week=${w.week}">Practice</a>
          </div>
        </div>
      </div>
    `).join("");
    el("app").innerHTML = `<h1>Weeks</h1>${list}`;
  }

  function viewWeek(n){
    setActiveNav("weeks");
    const w = D.weeks.find(x=>x.week===n);
    if(!w){ el("app").innerHTML="<p>Week not found.</p>"; return; }
    el("app").innerHTML = `
      <h1>${esc(w.title)}</h1>
      <div class="tabs">
        <a class="tab active" href="#week/${n}">Lesson</a>
        <a class="tab" href="#week/${n}/practice">Practice</a>
        <a class="tab" href="#week/${n}/obstacles">Obstacles</a>
        <a class="tab" href="#week/${n}/review">Review</a>
      </div>
      <div class="card">${w.lesson_html}</div>
      <div class="card">
        <h2>Do today’s practice (one screen)</h2>
        <p><a class="btn" href="#practice?week=${n}">Open Practice for Week ${String(n).padStart(2,"0")}</a></p>
      </div>
    `;
  }

  function viewWeekTab(n, tab){
    setActiveNav("weeks");
    const w = D.weeks.find(x=>x.week===n);
    if(!w){ el("app").innerHTML="<p>Week not found.</p>"; return; }
    const tabs = `
      <div class="tabs">
        <a class="tab ${tab==="lesson"?"active":""}" href="#week/${n}">Lesson</a>
        <a class="tab ${tab==="practice"?"active":""}" href="#week/${n}/practice">Practice</a>
        <a class="tab ${tab==="obstacles"?"active":""}" href="#week/${n}/obstacles">Obstacles</a>
        <a class="tab ${tab==="review"?"active":""}" href="#week/${n}/review">Review</a>
      </div>`;
    const html = tab==="practice"?w.practice_html : tab==="obstacles"?w.obstacles_html : tab==="review"?w.review_html : w.lesson_html;
    el("app").innerHTML = `
      <h1>${esc(w.title)}</h1>
      ${tabs}
      <div class="card">${html}</div>
      <div class="card">
        <h2>Practice (one screen)</h2>
        <p><a class="btn" href="#practice?week=${n}">Open Practice for Week ${String(n).padStart(2,"0")}</a></p>
      </div>
    `;
  }

  function viewPractice(params){
    setActiveNav("practice");
    stopTimer();
    const week = Number(params.get("week")||localStorage.getItem("sep_last_week")||1);
    localStorage.setItem("sep_last_week", week);
    const w = D.weeks.find(x=>x.week===week) || D.weeks[0];

    // days 1-7 (lightweight)
    const day = Number(params.get("day")||localStorage.getItem("sep_last_day")||1);
    localStorage.setItem("sep_last_day", day);

    const rec = (name)=>D.recitations[name].map(l=>`<div>${esc(l)}</div>`).join("");
    el("app").innerHTML = `
      <h1>Practice</h1>
      <div class="card">
        <h2>Recitations (optional)</h2>
        <p class="muted">Use like secular affirmations. Keep it simple.</p>
        <details open><summary>Orientation (30–45 sec)</summary>${rec("orientation")}</details>
        <details><summary>Ethics (30–45 sec)</summary>${rec("ethics")}</details>
        <details><summary>Metta (30–45 sec)</summary>${rec("metta")}</details>
      </div>

      <div class="card">
        <h2>Choose week/day</h2>
        <div class="row">
          <label class="muted">Week<br>
            <select id="wkSel"></select>
          </label>
          <label class="muted">Day<br>
            <select id="dySel">
              <option value="1">1</option><option value="2">2</option><option value="3">3</option>
              <option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">7</option>
            </select>
          </label>
          <a class="btn secondary" id="openWeekBtn" href="#week/${w.week}">Open week lesson</a>
        </div>
        <p class="muted">${esc(w.desc)}</p>
      </div>

      <div class="card">
        <h2>Today’s prompt (simple)</h2>
        <p><strong>Focus:</strong> ${esc(w.title)}</p>
        <p class="muted">If you don’t want to track days, repeat Day 1–3 until stable.</p>
        <div class="grid2">
          <div class="card">
            <h3>20-minute sit</h3><p class=\"muted\"><a href=\"#sit\">Instructions: How to Do the 20-Minute Sit</a></p>
            ${w.practice_html}
          </div>
          <div class="card">
            <h3>Quick log</h3>
            <label class="muted">Tone</label>
            <select id="tone"><option value="">Select…</option><option>Pleasant</option><option>Unpleasant</option><option>Neutral</option></select>
            <label class="muted" style="display:block;margin-top:10px">Arousal</label>
            <select id="arousal"><option value="">Select…</option><option>Calm</option><option>Activated</option><option>Overloaded</option></select>
            <label class="muted" style="display:block;margin-top:10px">Family</label>
            <select id="family"><option value="">Select…</option><option>Fear</option><option>Anger</option><option>Sadness</option><option>Joy</option><option>Disgust</option><option>Unclear</option></select>
            <label class="muted" style="display:block;margin-top:10px">Need sentence</label>
            <input id="need" placeholder="Something in me wants…" />
            <div class="row" style="margin-top:10px">
              <button class="btn" id="save">Save</button>
              <a class="btn secondary" href="#log">Log</a>
            </div>
            <div class="muted" id="saveMsg" style="margin-top:10px"></div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Timer</h2>
        <div class="row" style="margin-top:8px">
          <label class="muted" style="display:flex;gap:8px;align-items:center">
            <input type="checkbox" id="bellOn"> Bells (start + section changes + end)
          </label>
        </div>

        <div class="row">
          <button class="btn" id="tStart">Start 20-min sequence</button>
          <button class="btn secondary" id="tStop">Stop</button>
          <div class="muted timerline" id="tStatus">Idle</div>
        </div>
        <p class="muted">Sequence: 2m recitation/intention • 10m breath • 5m scan • 3m inquiry.</p>
      </div>
    `;

    // populate week select
    const wkSel = el("wkSel");
    wkSel.innerHTML = D.weeks.map(x=>`<option value="${x.week}">${String(x.week).padStart(2,"0")} – ${esc(x.title.split(": ").slice(1).join(": "))}</option>`).join("");
    wkSel.value = String(week);
    const dySel = el("dySel"); dySel.value = String(day);

    wkSel.addEventListener("change", ()=>{
      navTo(`practice?week=${wkSel.value}&day=${dySel.value}`);
    });
    dySel.addEventListener("change", ()=>{
      navTo(`practice?week=${wkSel.value}&day=${dySel.value}`);
    });


    // Bells toggle
    const bellBox = el("bellOn");
    if(bellBox){
      bellBox.checked = (localStorage.getItem("sep_bells") ?? "on") === "on";
      bellBox.addEventListener("change", ()=>{
        localStorage.setItem("sep_bells", bellBox.checked ? "on" : "off");
      });
    }

    el("tStart").addEventListener("click", startSequence);
    el("tStop").addEventListener("click", stopTimer);

    el("save").addEventListener("click", ()=>{
      const entry = {
        ts: new Date().toISOString(),
        week: Number(wkSel.value),
        day: Number(dySel.value),
        tone: el("tone").value,
        arousal: el("arousal").value,
        family: el("family").value,
        need: el("need").value
      };
      saveLog(entry);
      el("saveMsg").textContent = "Saved.";
      localStorage.setItem("sep_last_week", wkSel.value);
      localStorage.setItem("sep_last_day", dySel.value);
    });
  }

  function viewToolkit(){
    setActiveNav("toolkit");
    const cards = D.toolkit.map(t=>`
      <div class="card">
        <h2>${esc(t.name)}</h2>
        <ol>${t.content.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>
      </div>
    `).join("");
    el("app").innerHTML = `<h1>Toolkit</h1>${cards}`;
  }

  function viewEmotions(){
    setActiveNav("emotions");
    el("app").innerHTML = `
      <h1>Emotion Dictionary</h1>
      <div class="card">
        <input id="q" placeholder="Search: shame, anxiety, resentment..." style="width:100%">
        <p class="muted">If you don’t know, label tone + arousal and use “unclear.”</p>
      </div>
      <div id="res"></div>
    `;
    const render = (list)=>{
      el("res").innerHTML = list.map(t=>`
        <div class="card">
          <div class="row" style="justify-content:space-between">
            <h2 style="margin:0">${esc(t.term)}</h2>
            <span class="muted">${esc(t.family)}</span>
          </div>
          <p>${esc(t.definition)}</p>
          <p class="muted"><strong>Body:</strong> ${esc(t.body)}</p>
          <p class="muted"><strong>Urge:</strong> ${esc(t.urge)}</p>
          ${t.confused_with ? `<p class="muted"><strong>Often confused with:</strong> ${esc(t.confused_with)}</p>` : ``}
          ${t.need_hint ? `<p class="muted"><strong>Possible need:</strong> ${esc(t.need_hint)}</p>` : ``}
        </div>
      `).join("");
    };
    render(D.emotions);
    el("q").addEventListener("input", (e)=>{
      const q=(e.target.value||"").toLowerCase().trim();
      if(!q){ render(D.emotions); return; }
      const parts=q.split(/\s+/).filter(Boolean);
      const out=D.emotions.filter(t=>{
        const blob=(t.term+" "+t.family+" "+t.definition+" "+t.body+" "+t.urge).toLowerCase();
        return parts.every(p=>blob.includes(p));
      });
      render(out);
    });
  }

  function viewGlossary(){
    setActiveNav("glossary");
    el("app").innerHTML = `
      <h1>Glossary</h1>
      <div class="card">
        <input id="gq" placeholder="Search: dukkha, validation, right effort..." style="width:100%">
        <p class="muted">This glossary explains terms in beginner, secular language.</p>
      </div>
      <div id="gres"></div>
      <div class="card">
        <p class="muted">Need emotion-word detail? See <a href="#emotions">Emotion Dictionary</a>.</p>
      </div>
    `;
    const render = (list)=>{
      el("gres").innerHTML = list.map(g=>`
        <div class="card">
          <h2 style="margin:0">${esc(g.term)}</h2>
          <p class="muted">${esc(g.def)}</p>
        </div>
      `).join("");
    };
    render(D.glossary);
    el("gq").addEventListener("input", (e)=>{
      const q = (e.target.value||"").toLowerCase().trim();
      if(!q){ render(D.glossary); return; }
      const out = D.glossary.filter(x=>(x.term+" "+x.def).toLowerCase().includes(q));
      render(out);
    });
  }

  
  function viewSitInstructions(){
    setActiveNav("practice");
    el("app").innerHTML = `
      <h1>How to Do the 20-Minute Sit</h1>
      <h2>Recitation (1–2 min)</h2>
      <p>Reset your intention. Not religious. Just orienting toward clarity and repair.</p>
      <h2>Breath (10 min)</h2>
      <p>Pick one anchor. When distracted, label “thinking” and return.</p>
      <h2>Body Scan (5 min)</h2>
      <p>Jaw → chest → gut. Name raw sensation only.</p>
      <h2>Inquiry (3–4 min)</h2>
      <ol>
        <li>Sensation</li>
        <li>Tone</li>
        <li>Arousal</li>
        <li>Emotion family or unclear</li>
        <li>Need sentence</li>
      </ol>
      <p>If unclear, that is success.</p>
    `;
  }

  function viewLog(){
    setActiveNav("log");
    const logs = getLogs().slice().reverse();
    const rows = logs.map(x=>`
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <div><strong>Week ${String(x.week).padStart(2,"0")} Day ${x.day}</strong></div>
          <div class="muted">${new Date(x.ts).toLocaleString()}</div>
        </div>
        <div class="muted">Tone: ${esc(x.tone||"—")} • Arousal: ${esc(x.arousal||"—")} • Family: ${esc(x.family||"—")}</div>
        <div>${esc(x.need||"")}</div>
      </div>
    `).join("");
    el("app").innerHTML = `
      <h1>Log</h1>
      <div class="card">
        <p class="muted">Local-only. This device only.</p>
        <div class="row">
          <button class="btn secondary" id="clear">Clear log</button>
        </div>
      </div>
      ${rows || "<p class='muted'>No entries yet.</p>"}
    `;
    const btn=el("clear");
    btn.addEventListener("click", ()=>{
      localStorage.removeItem("sep_logs_v3");
      viewLog();
    });
  }

  function parsePracticeQuery(route){
    const parts = route.split("?");
    const qs = parts[1] || "";
    return new URLSearchParams(qs);
  }


  function viewBook(){
    setActiveNav("home");
    const weeks = D.weeks;
    const toc = weeks.map(w=>`<li><a href="#book?week=${w.week}">${w.title}</a></li>`).join("");
    const params = (location.hash.split("?")[1]||"");
    const sp = new URLSearchParams(params);
    const onlyWeek = Number(sp.get("week")||"0");
    const shown = onlyWeek ? weeks.filter(x=>x.week===onlyWeek) : weeks;

    const blocks = shown.map(w=>`
      <div class="card" id="wk${w.week}">
        <h2 style="margin:0">${w.title}</h2>
        <div class="muted">${w.desc}</div>
        <div style="margin-top:10px">${w.lesson_html}</div>
      </div>
    `).join("");

    el("app").innerHTML = `
      <h1>Book</h1>
      <div class="card">
        <p class="muted">This is the full book embedded inside the app. Use Table of Contents to jump, or open a single week.</p>
        <details>
          <summary><strong>Table of contents</strong></summary>
          <ol>${toc}</ol>
        </details>
        <p class="muted">Tip: Use your browser “Find on Page” to search (e.g., “blanking”, “repair”, “defensiveness”).</p>
      </div>
      ${blocks}
    `;
  }

  function router(){
    const r = currentRoute();
    if(r==="home") return viewHome();
    if(r.startsWith("book")) return viewBook();
    if(r==="weeks") return viewWeeks();
    if(r.startsWith("week/")){
      const bits=r.split("/");
      const n=Number(bits[1]);
      if(bits.length===2) return viewWeek(n);
      return viewWeekTab(n, bits[2] || "lesson");
    }
    if(r==="sit") return viewSitInstructions();
    if(r.startsWith("practice")){
      const params = parsePracticeQuery(r);
      return viewPractice(params);
    }
    if(r==="toolkit") return viewToolkit();
    if(r==="emotions") return viewEmotions();
    if(r==="glossary") return viewGlossary();
    if(r==="log") return viewLog();
    // default
    viewHome();
  }

  window.addEventListener("hashchange", router);
  router();
})();
