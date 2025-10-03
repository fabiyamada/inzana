// Simple Web Audio instrument with UI bindings, ADSR, filter, delay, noise, save/load presets.

const ctx = new (window.AudioContext || window.webkitAudioContext)();

let nodes = {};
let activeSources = [];

// UI refs - defer DOM queries until DOM is ready
const $ = id => document.getElementById(id);

// Replace immediate element queries (was const ...) with deferred initialization
let sourceType, waveform, freq, freqVal, level;
let attack, decay, sustain, release, noteLength;
let filterType, cutoff, cutVal;
let delayTime, delayFeedback;
let playBtn, stopBtn, randomizeBtn, saveBtn, loadInput, saveToLibraryBtn;

// add visualizer refs (near other top-level UI refs)
let visCanvas, visCtx;
let visCanvas2, visCtx2;
let _visAnim = null;
let _advAnim = null;
let _visData = null;
let _advData = null;
let _advShapes = [];

// NEW: debug toggle for verbose visualizer logs
let _advDebug = true;

// --- NEW: Musical keyboard helpers (three-octave UI + computer-key mapping) ---
const _kbdBaseFreq = 261.6256; // middle C (C4)
const _kbdNoteNames = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const _kbdComputerKeys = ['a','w','s','e','d','f','t','g','y','h','u','j']; // maps to middle octave
const _pressedKeys = new Set();
const _kbdOctaves = 3;
const _kbdStartOctaveOffset = -1; // start one octave below C4 -> keyboard spans C3..B5

function createKeyboardUI(){
	// avoid recreating
	if(document.getElementById('keyboardPanel')) return;

	// prefer explicit keyboard container (placed after visualizers)
	// fallback to the bottom area if keyboardContainer is not present
	const keyboardParent = document.getElementById('keyboardContainer') || getOrCreateBottomArea();

	const panel = document.createElement('div');
	panel.id = 'keyboardPanel';
	panel.style.display = 'flex';
	panel.style.flexDirection = 'column';
	panel.style.gap = '8px';
	panel.style.flex = '1 1 100%';
	panel.style.minWidth = '320px';

	panel.style.padding = '10px';
	panel.style.borderRadius = '8px';
	panel.style.boxShadow = '0 6px 30px rgba(2,6,23,0.12)';
	panel.style.fontFamily = 'system-ui, monospace';

	const title = document.createElement('div');
	title.textContent = `Keyboard — ${_kbdOctaves} octaves (Middle = C4)`;
	title.style.fontWeight = '600';
	title.style.marginBottom = '6px';
	panel.appendChild(title);

	const kbWrap = document.createElement('div');
	kbWrap.style.position = 'relative';
	kbWrap.style.height = '120px';
	kbWrap.style.userSelect = 'none';
	kbWrap.style.display = 'flex';
	kbWrap.style.alignItems = 'flex-end';
	kbWrap.style.padding = '6px 4px';
	kbWrap.style.boxSizing = 'border-box';
	kbWrap.style.gap = '0';

	// we'll create white keys as flex children; total semitones and white key count:
	const totalSemitones = _kbdOctaves * 12;
	let totalWhiteCount = 0;
	for(let i=0;i<totalSemitones;i++){
		const name = _kbdNoteNames[i % 12];
		if(!name.includes('#')) totalWhiteCount++;
	}

	// create white key container (flex row)
	const whiteContainer = document.createElement('div');
	whiteContainer.style.display = 'flex';
	whiteContainer.style.flex = '1 1 auto';
	whiteContainer.style.height = '100%';
	whiteContainer.style.alignItems = 'flex-end';
	whiteContainer.style.gap = '0';
	whiteContainer.style.boxSizing = 'border-box';
	kbWrap.appendChild(whiteContainer);

	// black keys overlay (absolute)
	const blackContainer = document.createElement('div');
	blackContainer.style.position = 'absolute';
	blackContainer.style.left = '0';
	blackContainer.style.right = '0';
	blackContainer.style.top = '0';
	blackContainer.style.bottom = '0';
	blackContainer.style.pointerEvents = 'none';
	kbWrap.appendChild(blackContainer);

	// create keys in sequence across octaves
	let createdWhite = 0;
	for(let i=0;i<totalSemitones;i++){
		const name = _kbdNoteNames[i % 12];
		const globalSemitoneIndex = i;
		const semitoneOffsetFromC4 = i + (_kbdStartOctaveOffset * 12);
		const freq = _kbdBaseFreq * Math.pow(2, semitoneOffsetFromC4 / 12);
		const octaveIndex = Math.floor(i / 12);
		const octaveNumber = 4 + _kbdStartOctaveOffset + octaveIndex; // e.g., 3..5

		if(name.includes('#')){
			// black key - position as percent across keyboard
			const pct = ((i + 0.5) / totalSemitones) * 100;
			const bk = document.createElement('div');
			bk.className = 'sd-black-key';
			bk.style.position = 'absolute';
			bk.style.left = `calc(${pct}% - 12px)`;
			bk.style.width = '24px';
			bk.style.height = '66%';
			// bk.style.background = '#111827';
			bk.style.border = '1px solid rgba(255,255,255,0.06)';
			bk.style.borderRadius = '4px';
			bk.style.zIndex = '2';
			bk.style.pointerEvents = 'auto';
			bk.style.display = 'flex';
			bk.style.alignItems = 'flex-end';
			bk.style.justifyContent = 'center';
			bk.style.paddingBottom = '6px';
			bk.style.cursor = 'pointer';
			bk.style.color = '#fff';
			// label black keys for middle octave only
			if(octaveIndex === Math.floor(_kbdOctaves/2)){
				bk.textContent = (_kbdComputerKeys[i % 12] || '').toUpperCase();
			}
			blackContainer.appendChild(bk);
			attachKeyEvents(bk, freq);
		} else {
			// white key - add flex child sized relative (equal widths)
			const wk = document.createElement('div');
			wk.className = 'sd-white-key';
			wk.style.flex = '1 1 0';
			wk.style.height = '100%';
			wk.style.background = '#fff';
			wk.style.border = '1px solid #ddd';
			wk.style.borderRadius = '4px';
			wk.style.margin = '0 1px';
			wk.style.display = 'flex';
			wk.style.alignItems = 'flex-end';
			wk.style.justifyContent = 'center';
			wk.style.paddingBottom = '6px';
			wk.style.boxSizing = 'border-box';
			wk.style.cursor = 'pointer';
			// label as "C4" etc. show computer key for middle octave only
			const lbl = document.createElement('div');
			lbl.style.fontSize = '12px';
			lbl.style.color = '#111827';
			lbl.style.opacity = '0.85';
			const compKeyLabel = (octaveIndex === Math.floor(_kbdOctaves/2)) ? (_kbdComputerKeys[i % 12] ? ' (' + _kbdComputerKeys[i % 12].toUpperCase() + ')' : '') : '';
			lbl.textContent = name + octaveNumber + compKeyLabel;
			wk.appendChild(lbl);

			whiteContainer.appendChild(wk);
			attachKeyEvents(wk, freq);
			createdWhite++;
		}
	}

	panel.appendChild(kbWrap);
	// append into preferred parent so keyboard appears after visualizers container
	keyboardParent.appendChild(panel);

	// enable computer-key handlers
	installComputerKeyboardHandlers();
}

function attachKeyEvents(el, freq){
	el.addEventListener('mousedown', async (ev) => {
		ev.preventDefault();
		if(ctx.state === 'suspended') await ctx.resume();
		createNodes();
		nodes.filter.type = filterType.value;
		nodes.filter.frequency.setValueAtTime(parseFloat(cutoff.value), ctx.currentTime);
		nodes.delay.delayTime.setValueAtTime(parseFloat(delayTime.value), ctx.currentTime);
		nodes.feedback.gain.setValueAtTime(parseFloat(delayFeedback.value), ctx.currentTime);
		playNote(freq);
		if(nodes.analyser){
			startVisualizer();
			startAdvancedVisualizer();
		}
	});
	el.addEventListener('touchstart', async (ev) => {
		ev.preventDefault();
		if(ctx.state === 'suspended') await ctx.resume();
		createNodes();
		nodes.filter.type = filterType.value;
		nodes.filter.frequency.setValueAtTime(parseFloat(cutoff.value), ctx.currentTime);
		nodes.delay.delayTime.setValueAtTime(parseFloat(delayTime.value), ctx.currentTime);
		nodes.feedback.gain.setValueAtTime(parseFloat(delayFeedback.value), ctx.currentTime);
		playNote(freq);
		if(nodes.analyser){
			startVisualizer();
			startAdvancedVisualizer();
		}
	}, {passive:false});
}

function installComputerKeyboardHandlers(){
	if(installComputerKeyboardHandlers._installed) return;
	installComputerKeyboardHandlers._installed = true;

	document.addEventListener('keydown', async (e) => {
		const tgt = e.target;
		if(tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return;
		const key = (e.key || '').toLowerCase();
		const idx = _kbdComputerKeys.indexOf(key);
		if(idx === -1) return;
		if(_pressedKeys.has(key)) return;
		_pressedKeys.add(key);
		const freq = _kbdBaseFreq * Math.pow(2, idx/12);
		if(ctx.state === 'suspended') await ctx.resume();
		createNodes();
		nodes.filter.type = filterType.value;
		nodes.filter.frequency.setValueAtTime(parseFloat(cutoff.value), ctx.currentTime);
		nodes.delay.delayTime.setValueAtTime(parseFloat(delayTime.value), ctx.currentTime);
		nodes.feedback.gain.setValueAtTime(parseFloat(delayFeedback.value), ctx.currentTime);
		playNote(freq);
		if(nodes.analyser){
			startVisualizer();
			startAdvancedVisualizer();
		}
	});

	document.addEventListener('keyup', (e) => {
		const key = (e.key || '').toLowerCase();
		if(_pressedKeys.has(key)) _pressedKeys.delete(key);
		// envelope handles release; do not force-stop
	});
}

// --- Existing code continues ---

function initUI(){
	// assign DOM elements
	sourceType = $('sourceType');
	waveform = $('waveform');
	freq = $('freq');
	freqVal = $('freqVal');
	level = $('level');

	attack = $('attack'); decay = $('decay'); sustain = $('sustain'); release = $('release'); noteLength = $('noteLength');

	filterType = $('filterType'); cutoff = $('cutoff'); cutVal = $('cutVal');

	delayTime = $('delayTime'); delayFeedback = $('delayFeedback');

	playBtn = $('play'); stopBtn = $('stop'); randomizeBtn = $('randomize');
	// fixed: add missing closing paren for saveBtn assignment
	    saveBtn = $('savePreset'); loadInput = $('loadPreset');
    saveToLibraryBtn = $('saveToLibrary');

    // wire the main "Save to Library" UI button (was missing)
    if(saveToLibraryBtn){
        saveToLibraryBtn.addEventListener('click', ()=> {
            const name = prompt('Name for this preset (leave empty to use timestamp):');
            saveToLibrary(name && name.trim() ? name.trim() : null);
        });
    }

	// --- New: add concise UI hints for controls to suggest better perceptual ranges ---
	if(attack) attack.title = 'Attack (try 0.005 - 0.12). Very small values give percussive punch; larger values soften the onset.';
	if(decay) decay.title = 'Decay (try 0.05 - 1.2). Controls how quickly brightness/level falls to sustain.';
	if(sustain) sustain.title = 'Sustain (0..1). Higher sustain keeps note level and brightness longer.';
	if(release) release.title = 'Release (try 0.05 - 2.0). Longer values produce audible tails; use with longer noteLength.';
	if(noteLength) noteLength.title = 'Note length (seconds). Combine with release for long evolving notes.';
	if(cutoff) cutoff.title = 'Filter cutoff (Hz). Try 400 - 4000 for tonal change; higher yields brighter sounds.';
	if(delayTime) delayTime.title = 'Delay time (s). Try 0.05 - 0.6 for rhythmic echoes.';
	if(delayFeedback) delayFeedback.title = 'Delay feedback (0..1). >0.7 yields long resonant repeats (visual bursts may appear).';

	// new: visualizer canvas refs
	visCanvas = $('visCanvas');
	if(visCanvas){
		visCtx = visCanvas.getContext('2d');
		resizeVisualizer();
		window.addEventListener('resize', resizeVisualizer);
	}

	// NEW: advanced visualizer canvas init
	visCanvas2 = $('visCanvas2');
	if(visCanvas2){
		visCtx2 = visCanvas2.getContext('2d');
		resizeAdvancedVisualizer();
		window.addEventListener('resize', resizeAdvancedVisualizer);
		if(_advDebug) console.debug('initUI: visCanvas2 initialized', {visCanvas2, visCtx2});
	}

	// simple guards
	if(!playBtn || !stopBtn){
		console.warn('Play/Stop buttons not found in DOM.');
		return;
	}

	// input displays
	freq.oninput = () => { freqVal.textContent = freq.value; updateCodePanel(); };
	cutoff.oninput = () => { cutVal.textContent = cutoff.value; updateCodePanel(); };

	// existing UI wiring moved here
	playBtn.addEventListener('click', async ()=>{
		if(ctx.state === 'suspended') await ctx.resume();
		createNodes();
		// update effect params
		nodes.filter.type = filterType.value;
		nodes.filter.frequency.setValueAtTime(parseFloat(cutoff.value), ctx.currentTime);
		nodes.delay.delayTime.setValueAtTime(parseFloat(delayTime.value), ctx.currentTime);
		nodes.feedback.gain.setValueAtTime(parseFloat(delayFeedback.value), ctx.currentTime);
		playNote();
		// start visualizers when playing
		if(nodes.analyser){
			startVisualizer();
			startAdvancedVisualizer();
		}
	});

	stopBtn.addEventListener('click', ()=> stopAll());

	randomizeBtn.addEventListener('click', ()=> {
		// randomized simple preset (same logic as before)
		if(Math.random() > 0.4){
			sourceType.value = 'osc';
			waveform.value = ['sine','square','sawtooth','triangle'][Math.floor(Math.random()*4)];
		} else {
			sourceType.value = 'noise';
		}
		freq.value = (20 + Math.random()*4000).toFixed(0);
		freqVal.textContent = freq.value;
		level.value = (0.2 + Math.random()*0.8).toFixed(2);
		attack.value = (Math.random()*0.2).toFixed(2);
		decay.value = (Math.random()*1.5).toFixed(2);
		sustain.value = (Math.random()*0.9).toFixed(2);
		release.value = (Math.random()*2).toFixed(2);
		noteLength.value = (0.2 + Math.random()*4).toFixed(2);
		filterType.value = ['lowpass','highpass','bandpass'][Math.floor(Math.random()*3)];
		cutoff.value = (50 + Math.random()*10000).toFixed(0);
		cutVal.textContent = cutoff.value;
		delayTime.value = (Math.random()*0.4).toFixed(2);
		delayFeedback.value = (Math.random()*0.8).toFixed(2);
	});

	saveBtn.addEventListener('click', ()=> {
		const preset = {
			sourceType: sourceType.value,
			waveform: waveform.value,
			freq: freq.value,
			level: level.value,
			attack: attack.value, decay: decay.value, sustain: sustain.value, release: release.value, noteLength: noteLength.value,
			filterType: filterType.value, cutoff: cutoff.value,
			delayTime: delayTime.value, delayFeedback: delayFeedback.value
		};
		const blob = new Blob([JSON.stringify(preset, null, 2)], {type:'application/json'});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url; a.download = 'preset.json';
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	});

	loadInput.addEventListener('change', (ev)=> {
		const f = ev.target.files && ev.target.files[0];
		if(!f) return;
		const r = new FileReader();
		r.onload = e => {
			try{
				const preset = JSON.parse(e.target.result);
				Object.keys(preset).forEach(k=>{
					const el = $(k);
					if(el){
						el.value = preset[k];
						if(k === 'freq') freqVal.textContent = preset[k];
						if(k === 'cutoff') cutVal.textContent = preset[k];
					} else {
						if(k === 'waveform') waveform.value = preset[k];
						if(k === 'sourceType') sourceType.value = preset[k];
					}
				});
			}catch(err){ console.error('Invalid preset', err); }
		};
		r.readAsText(f);
	});

	// Add keyboard shortcuts and help UI (moved here so refs exist)
	// (use existing togglePlay, makeHelpOverlay, toggleHelp functions - ensure they are present)
	// keyboard shortcuts (ignore when typing in inputs)
	document.addEventListener('keydown', async (e) => {
		const tgt = e.target;
		if(tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.isContentEditable)) return;
		// Space or 'P' to toggle play
		if(e.code === 'Space' || e.key.toLowerCase() === 'p'){
			e.preventDefault();
			await togglePlay();
			return;
		}
		// 'S' to stop
		if(e.key.toLowerCase() === 's'){
			stopAll();
			return;
		}
		// 'R' to randomize
		if(e.key.toLowerCase() === 'r'){
			randomizeBtn.click();
			return;
		}
		// '?' to show help (Shift+/)
		if(e.key === '?' || (e.shiftKey && e.key === '/')){
			toggleHelp();
			return;
		}
	});

	// initialize help overlay hidden
	const help = makeHelpOverlay();
	help.style.display = 'none';

	// create code panel and wire inputs to update snippet
	createCodePanel();

	// --- NEW: create library panel so users can save/load presets locally ---
	createLibraryPanel();

	// NEW: ensure advanced visualizer sits immediately after the basic visualizer
	// (do not move it into the "bottom area" — keep it adjacent in the visualizers region)
	try {
		const visual = document.getElementById('visualizerPanel');
		const adv = document.getElementById('visualizerPanel2');
		if(adv && visual && visual.parentNode && adv.parentNode !== visual.parentNode){
			visual.parentNode.insertBefore(adv, visual.nextSibling);
		}
	} catch(e){
		console.warn('Could not ensure advanced visualizer position:', e);
	}

	// NEW: create musical keyboard (one octave)
	createKeyboardUI();

	// inputs to watch for changes so the snippet updates live
	[
		sourceType, waveform, freq, level,
		attack, decay, sustain, release, noteLength,
		filterType, cutoff, delayTime, delayFeedback
	].forEach(el => {
		if(!el) return;
		el.addEventListener('input', () => { updateCodePanel(); updateShapesFromControls(); });
	});

	// ensure randomize updates the code preview and visualizer
	if(randomizeBtn){
		randomizeBtn.addEventListener('click', ()=> {
			updateCodePanel();
			updateShapesFromControls();
			// small delay to allow createNodes later if played
			setTimeout(()=> { resizeVisualizer(); resizeAdvancedVisualizer(); }, 50);
		});
	}

	// update once at start
	updateCodePanel();
	updateShapesFromControls();
}

// call init when DOM ready
if(document.readyState === 'loading'){
	document.addEventListener('DOMContentLoaded', initUI);
} else {
	initUI();
}

// Build base audio graph
function createNodes(){
	// clean if exists
	if(nodes.master) { try{ nodes.master.disconnect(); }catch(e){} }
	nodes.master = ctx.createGain();
	nodes.master.gain.value = 1;

	// safe defaults if UI refs not yet available
	const ft = (typeof filterType !== 'undefined' && filterType && filterType.value) ? filterType.value : 'lowpass';
	const cutoffVal = (typeof cutoff !== 'undefined' && cutoff && cutoff.value) ? parseFloat(cutoff.value) : 1000;
	const delayTimeVal = (typeof delayTime !== 'undefined' && delayTime && delayTime.value) ? parseFloat(delayTime.value) : 0.15;
	const delayFeedbackVal = (typeof delayFeedback !== 'undefined' && delayFeedback && delayFeedback.value) ? parseFloat(delayFeedback.value) : 0.3;

	// filter
	nodes.filter = ctx.createBiquadFilter();
	nodes.filter.type = ft;
	nodes.filter.frequency.value = cutoffVal;

	// delay
	nodes.delay = ctx.createDelay(5.0);
	nodes.delay.delayTime.value = delayTimeVal;
	nodes.feedback = ctx.createGain();
	nodes.feedback.gain.value = delayFeedbackVal;

	// reverb (small impulse)
	nodes.reverb = ctx.createConvolver();
	nodes.reverb.buffer = makeImpulse(2.0, 2.0);

	// output gain (for envelope path) - must be unity so per-source envelopes work
	nodes.output = ctx.createGain();
	nodes.output.gain.value = 1;

	// analyser (for visualizer) - recreate/replace if present
	if(nodes.analyser){ try{ nodes.analyser.disconnect(); }catch(e){} }
	nodes.analyser = ctx.createAnalyser();
	nodes.analyser.fftSize = 2048;
	nodes.analyser.smoothingTimeConstant = 0.05;

	// NEW: debug log for analyser info
	if(_advDebug) {
		try {
			console.debug('createNodes: analyser created', {fftSize: nodes.analyser.fftSize, frequencyBinCount: nodes.analyser.frequencyBinCount});
		} catch(e){ console.warn('createNodes: debug log failed', e); }
	}

	// connect graph: output -> filter -> delay -> feedback -> master
	nodes.output.connect(nodes.filter);
	nodes.filter.connect(nodes.delay);
	nodes.delay.connect(nodes.feedback);
	nodes.feedback.connect(nodes.delay);
	nodes.delay.connect(nodes.master);
	// direct dry path
	nodes.filter.connect(nodes.master);
	// reverb send
	nodes.filter.connect(nodes.reverb);
	nodes.reverb.connect(nodes.master);

	// connect master -> analyser -> destination (replace direct destination)
	try{ nodes.master.disconnect(); }catch(e){}
	nodes.master.connect(nodes.analyser);
	nodes.analyser.connect(ctx.destination);
}

// helper: noise buffer
function makeNoiseBuffer(){
	const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
	const data = buf.getChannelData(0);
	for(let i=0;i<data.length;i++) data[i] = (Math.random()*2-1) * Math.pow(1 - i/data.length, 1);
	return buf;
}

// helper: impulse for reverb
function makeImpulse(durationSec = 2, decay = 2){
	const rate = ctx.sampleRate;
	const len = rate * durationSec;
	const impulse = ctx.createBuffer(2, len, rate);
	for(let ch=0; ch<2; ch++){
		const data = impulse.getChannelData(ch);
		for(let i=0;i<len;i++){
			data[i] = (Math.random()*2-1) * Math.pow(1 - i/len, decay);
		}
	}
	return impulse;
}

// play note - now supports an optional overrideFreq so callers can play arbitrary pitches
function playNote(overrideFreq){
	const now = ctx.currentTime;
	const envA = parseFloat(attack.value);
	const envD = parseFloat(decay.value);
	const envS = parseFloat(sustain.value);
	const envR = parseFloat(release.value);
	const len = parseFloat(noteLength.value);

	// create source
	let src;
	if(sourceType.value === 'noise'){
		const bufSrc = ctx.createBufferSource();
		bufSrc.buffer = makeNoiseBuffer();
		bufSrc.loop = true;
		src = bufSrc;
	} else {
		const osc = ctx.createOscillator();
		osc.type = waveform.value;
		// use overrideFreq if provided (for keyboard) otherwise use freq input
		osc.frequency.value = (typeof overrideFreq !== 'undefined' && overrideFreq !== null) ? overrideFreq : parseFloat(freq.value);
		src = osc;
	}

	// connect
	const g = ctx.createGain();
	g.gain.value = 0;
	src.connect(g);
	g.connect(nodes.output);

	// schedule oscillator/noise
	if(src.start) src.start(now);
	activeSources.push({src, gainNode: g, stopAt: now + len + envR + 0.1});

	// ADSR envelope (improved perceptual response)
	const out = g.gain;
	out.cancelScheduledValues(now);
	const minVal = 0.0001;
	out.setValueAtTime(minVal, now);

	// Use short minimums to keep ramps audible; prefer exponential when possible for punchier dynamics
	const safeA = Math.max(0.003, envA);
	const safeD = Math.max(0.01, envD);
	const safeR = Math.max(0.01, envR);
	try {
		out.exponentialRampToValueAtTime(1.0, now + safeA);
	} catch(e){
		out.linearRampToValueAtTime(1.0, now + safeA);
	}
	// decay -> sustain
	out.linearRampToValueAtTime(Math.max(envS, 0.001), now + safeA + safeD);

	// hold at sustain until note end then release
	out.setValueAtTime(Math.max(envS, 0.001), now + len);
	try {
		out.exponentialRampToValueAtTime(minVal, now + len + safeR);
	} catch(e){
		out.linearRampToValueAtTime(minVal, now + len + safeR);
	}

	// master level
	nodes.master.gain.setValueAtTime(parseFloat(level.value), now);

	// --- NEW: subtle filter-frequency sweep tied to envelope so ADSR affects brightness too ---
	if(nodes && nodes.filter){
		const baseCut = Math.max(40, parseFloat(cutoff.value));
		// start slightly darker, rise with attack/decay to a brighter point influenced by sustain, then return
		try{ nodes.filter.frequency.cancelScheduledValues(now); }catch(e){}
		nodes.filter.frequency.setValueAtTime(Math.max(40, baseCut * 0.6), now);
		nodes.filter.frequency.linearRampToValueAtTime(baseCut + (envS * 2200) + 200, now + safeA + safeD);
		nodes.filter.frequency.linearRampToValueAtTime(baseCut, now + len + safeR);
	}

	// auto stop cleanup
	setTimeout(() => {
		try{
			if(src.stop) src.stop();
			g.disconnect();
		}catch(e){}
		// remove from active
		activeSources = activeSources.filter(s => s.src !== src);
	}, (len + envR + 0.2) * 1000);
}

// stop all
function stopAll(){
	activeSources.forEach(s=>{
		try{ if(s.src.stop) s.src.stop(); }catch(e){}
		try{ s.gainNode.disconnect(); }catch(e){}
	});
	activeSources = [];
	// stop the visualizers
	stopVisualizer();
	stopAdvancedVisualizer();   // NEW
}

// Add: keyboard shortcuts, togglePlay helper and a small help overlay
async function togglePlay(){
	// if anything is playing, stop; otherwise start a note
	if(activeSources.length){
		stopAll();
		return;
	}
	if(ctx.state === 'suspended') await ctx.resume();
	createNodes();
	// update effect params quickly before play
	nodes.filter.type = filterType.value;
	nodes.filter.frequency.setValueAtTime(parseFloat(cutoff.value), ctx.currentTime);
	nodes.delay.delayTime.setValueAtTime(parseFloat(delayTime.value), ctx.currentTime);
	nodes.feedback.gain.setValueAtTime(parseFloat(delayFeedback.value), ctx.currentTime);
	playNote();
	// start visualizer if analyser present
	if(nodes.analyser) {
		startVisualizer();
		startAdvancedVisualizer();     // NEW
	}
}

function makeHelpOverlay(){
	let el = document.getElementById('helpOverlay');
	if(el) return el;
	el = document.createElement('div');
	el.id = 'helpOverlay';
	el.style.position = 'fixed';
	el.style.right = '12px';
	el.style.bottom = '12px';
	el.style.padding = '10px 12px';
	el.style.background = 'rgba(0,0,0,0.75)';
	el.style.color = '#fff';
	el.style.fontSize = '13px';
	el.style.borderRadius = '8px';
	el.style.boxShadow = '0 4px 18px rgba(0,0,0,0.35)';
	el.style.zIndex = 9999;
	el.style.maxWidth = '260px';
	el.style.lineHeight = '1.3';
	el.innerHTML =
		"<strong>How to play</strong><br>" +
		"Play: click Play or press Space / P<br>" +
		"Stop: click Stop or press S<br>" +
		"Randomize: click Randomize or press R<br>" +
		"Toggle this help: press ?";

	document.body.appendChild(el);
	return el;
}

function toggleHelp(){
	const el = makeHelpOverlay();
	el.style.display = (el.style.display === 'none' || !el.style.display) ? 'block' : 'none';
}

// --- New: code preview / snippet generator UI and helpers ---

// NEW helper: create or return bottom area below the visualizer (or main controls)
function getOrCreateBottomArea(){
	let area = document.getElementById('sd_bottom_area');
	if(area) return area;

	// Prefer inserting after the visualizer panel if it exists
	const visual = document.getElementById('visualizerPanel');
	const mainEl = document.querySelector('main');
	area = document.createElement('div');
	area.id = 'sd_bottom_area';
	area.style.display = 'flex';
	area.style.gap = '12px';
	area.style.flexWrap = 'wrap';
	area.style.margin = '12px';
	area.style.alignItems = 'flex-start';
	area.style.justifyContent = 'flex-start';
	area.style.paddingTop = '8px';
	area.style.borderTop = '1px solid rgba(0,0,0,0.06)';

	if(visual && visual.parentNode){
		visual.parentNode.insertBefore(area, visual.nextSibling);
	} else if(mainEl && mainEl.parentNode){
		mainEl.parentNode.insertBefore(area, mainEl.nextSibling);
	} else {
		document.body.appendChild(area);
	}
	return area;
}

function createCodePanel(){
	if(document.getElementById('codePanel')) return;
	// prefer explicit container if present, otherwise fall back
	const bottom = document.getElementById('generatedJSandLibraryContainer') || getOrCreateBottomArea();

	const container = document.createElement('div');
	container.id = 'codePanel';
	// flexible sizing so it sits beside the library
	container.style.flex = '1 1 520px';
	container.style.minWidth = '300px';
	container.style.maxWidth = 'calc(100% - 320px)';
	container.style.background = '#0b1220';
	container.style.color = '#e6eef8';
	container.style.padding = '10px';
	container.style.borderRadius = '8px';
	container.style.boxShadow = '0 6px 30px rgba(2,6,23,0.12)';
	container.style.zIndex = 999;
	container.style.fontFamily = 'monospace';
	container.style.fontSize = '12px';

	const title = document.createElement('div');
	title.textContent = 'Generated JS (copy/paste)';
	title.style.fontWeight = '600';
	title.style.marginBottom = '6px';
	container.appendChild(title);

	const txt = document.createElement('textarea');
	txt.id = 'codeText';
	txt.readOnly = true;
	txt.style.width = '100%';
	txt.style.height = '240px';
	txt.style.resize = 'vertical';
	txt.style.background = '#071023';
	txt.style.color = '#e6eef8';
	txt.style.border = '1px solid rgba(255,255,255,0.06)';
	txt.style.padding = '8px';
	txt.style.borderRadius = '6px';
	container.appendChild(txt);

	const row = document.createElement('div');
	row.style.marginTop = '8px';
	row.style.display = 'flex';
	row.style.gap = '8px';

	const copyBtn = document.createElement('button');
	copyBtn.textContent = 'Copy';
	copyBtn.style.padding = '6px 10px';
	copyBtn.onclick = async () => {
		const code = document.getElementById('codeText').value;
		try{
			await navigator.clipboard.writeText(code);
			copyBtn.textContent = 'Copied';
			setTimeout(()=> copyBtn.textContent = 'Copy', 1200);
		}catch(e){
			console.warn('Copy failed', e);
		}
	};
	row.appendChild(copyBtn);

	const downloadBtn = document.createElement('button');
	downloadBtn.textContent = 'Download .js';
	downloadBtn.style.padding = '6px 10px';
	downloadBtn.onclick = () => {
		const code = document.getElementById('codeText').value;
		const blob = new Blob([code], {type:'text/javascript'});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'sound-snippet.js';
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	};
	row.appendChild(downloadBtn);

	// NEW: Load entire library into the Generated JS textarea
	const loadLibBtn = document.createElement('button');
	loadLibBtn.textContent = 'Load Library';
	loadLibBtn.style.padding = '6px 10px';
	loadLibBtn.title = 'Load all presets from library into the Generated JS panel';
	loadLibBtn.onclick = () => {
		try{
			const code = generateLibrarySnippet();
			const txt = document.getElementById('codeText');
			if(txt) txt.value = code;
		}catch(err){
			console.error('Failed to generate library snippet', err);
			alert('Could not generate library snippet (see console).');
		}
	};
	row.appendChild(loadLibBtn);

	// NEW: Save current preset into the in-app library
	const saveLibBtn = document.createElement('button');
	saveLibBtn.textContent = 'Save to Library';
	saveLibBtn.style.padding = '6px 10px';
	saveLibBtn.onclick = () => {
		const name = prompt('Name for this preset (leave empty to use timestamp):');
		saveToLibrary(name && name.trim() ? name.trim() : null);
	};
	row.appendChild(saveLibBtn);

	const closeBtn = document.createElement('button');
	closeBtn.textContent = 'Hide';
	closeBtn.style.marginLeft = 'auto';
	closeBtn.style.padding = '6px 10px';
	closeBtn.onclick = () => container.style.display = 'none';
	row.appendChild(closeBtn);

	container.appendChild(row);
	bottom.appendChild(container);
}

// Replace createLibraryPanel to append into bottom area and be non-fixed
function createLibraryPanel(){
	if(document.getElementById('libraryPanel')) return;
	// prefer explicit container if present, otherwise fall back
	const bottom = document.getElementById('generatedJSandLibraryContainer') || getOrCreateBottomArea();

	const panel = document.createElement('div');
	panel.id = 'libraryPanel';
	panel.style.flex = '0 0 300px';
	panel.style.minWidth = '240px';
	panel.style.maxHeight = '60vh';
	panel.style.overflow = 'auto';
	panel.style.padding = '8px';
	panel.style.borderRadius = '8px';
	panel.style.boxShadow = '0 6px 30px rgba(2,6,23,0.06)';
	panel.style.zIndex = 999;
	panel.style.fontFamily = 'system-ui, monospace';
	panel.style.fontSize = '13px';

	const title = document.createElement('div');
	title.textContent = 'Library';
	title.style.fontWeight = '700';
	title.style.marginBottom = '6px';
	panel.appendChild(title);

	const help = document.createElement('div');
	help.style.fontSize = '12px';

	help.style.marginBottom = '8px';
	help.textContent = 'Save multiple presets here to test before downloading.';
	panel.appendChild(help);

	const libList = document.createElement('div');
	libList.id = 'libList';
	panel.appendChild(libList);

	const row = document.createElement('div');
	row.style.display = 'flex';
	row.style.gap = '6px';
	row.style.marginTop = '8px';

	const importBtn = document.createElement('button');
	importBtn.textContent = 'Import';
	importBtn.onclick = () => {
		const fileInput = document.createElement('input');
		fileInput.type = 'file'; fileInput.accept = '.json';
		fileInput.onchange = (e) => {
			const f = e.target.files && e.target.files[0];
			if(!f) return;
			const r = new FileReader();
			r.onload = ev => {
				try{
					const preset = JSON.parse(ev.target.result);
					// try to save parsed preset (if valid object)
					if(preset && typeof preset === 'object'){
						const name = preset.name || null;
						// if object already, push directly
						const lib = loadLibrary();
						lib.push(Object.assign({}, preset, { name: name || (`import-${Date.now()}`) }));
						saveLibrary(lib);
						renderLibraryList();
						alert('Imported preset.');
					} else {
						alert('Invalid file');
					}
				}catch(err){ alert('Invalid file'); }
			};
			r.readAsText(f);
		};
		fileInput.click();
	};
	row.appendChild(importBtn);

	const clearBtn = document.createElement('button');
	clearBtn.textContent = 'Clear All';
	clearBtn.onclick = () => {
		if(!confirm('Clear entire library?')) return;
		saveLibrary([]);
		renderLibraryList();
	};
	row.appendChild(clearBtn);

	const closeBtn = document.createElement('button');
	closeBtn.textContent = 'Hide';
	closeBtn.style.marginLeft = 'auto';
	closeBtn.onclick = () => panel.style.display = 'none';
	row.appendChild(closeBtn);

	panel.appendChild(row);
	bottom.appendChild(panel);
	renderLibraryList();
}

function renderLibraryList(){
	const lib = loadLibrary();
	const list = document.getElementById('libList');
	if(!list) return;
	list.innerHTML = '';
	if(lib.length === 0){
		const empty = document.createElement('div');
		empty.style.color = '#666';
		empty.textContent = '(no presets saved)';
		list.appendChild(empty);
		return;
	}
	lib.forEach((p, idx) => {
		const item = document.createElement('div');
		item.style.display = 'flex';
		item.style.alignItems = 'center';
		item.style.gap = '6px';
		item.style.padding = '6px';
		item.style.borderBottom = '1px solid #eee';

		const label = document.createElement('div');
		label.style.flex = '1';
		label.style.fontSize = '13px';
		label.textContent = p.name || ('preset ' + (idx+1));
		item.appendChild(label);

		const playBtn = document.createElement('button');
		playBtn.textContent = 'Play';
		playBtn.onclick = async () => {
			applyPresetToUI(p);
			// ensure audio context resumed and then play
			if(ctx.state === 'suspended') await ctx.resume();
			createNodes();
			playNote();
			// start visualizers for library-played sound
			if(nodes.analyser){
				startVisualizer();
				startAdvancedVisualizer();
			}
		};
		item.appendChild(playBtn);

		const loadBtn = document.createElement('button');
		loadBtn.textContent = 'Load';
		loadBtn.onclick = () => {
			applyPresetToUI(p);
			alert('Preset loaded into controls.');
		};
		item.appendChild(loadBtn);

		const delBtn = document.createElement('button');
		delBtn.textContent = 'Delete';
		delBtn.onclick = () => deleteFromLibrary(idx);
		item.appendChild(delBtn);

		list.appendChild(item);
	});
}

// Add: missing helpers used by initUI/createLibraryPanel/etc.
// place these after the top-level variable declarations (before initUI)
function loadLibrary(){
	try {
		return JSON.parse(localStorage.getItem('sd_library') || '[]');
	} catch (e){
		return [];
	}
}

function saveLibrary(arr){
	try {
		localStorage.setItem('sd_library', JSON.stringify(arr || []));
	} catch (e){
		console.warn('saveLibrary failed', e);
	}
}

function getCurrentPreset(){
	return {
		name: null,
		sourceType: sourceType ? sourceType.value : 'osc',
		waveform: waveform ? waveform.value : 'sine',
		freq: freq ? freq.value : '440',
		level: level ? level.value : '0.7',
		attack: attack ? attack.value : '0.01',
		decay: decay ? decay.value : '0.2',
		sustain: sustain ? sustain.value : '0.6',
		release: release ? release.value : '0.5',
		noteLength: noteLength ? noteLength.value : '1.0',
		filterType: filterType ? filterType.value : 'lowpass',
		cutoff: cutoff ? cutoff.value : '1000',
		delayTime: delayTime ? delayTime.value : '0.15',
		delayFeedback: delayFeedback ? delayFeedback.value : '0.3',
		createdAt: Date.now()
	};
}

function applyPresetToUI(p){
	if(!p) return;
	if(sourceType) sourceType.value = p.sourceType || 'osc';
	if(waveform) waveform.value = p.waveform || 'sine';
	if(freq){ freq.value = p.freq || 440; if(freqVal) freqVal.textContent = freq.value; }
	if(level) level.value = p.level || 0.7;
	if(attack) attack.value = p.attack || 0.01;
	if(decay) decay.value = p.decay || 0.2;
	if(sustain) sustain.value = p.sustain || 0.6;
	if(release) release.value = p.release || 0.5;
	if(noteLength) noteLength.value = p.noteLength || 1.0;
	if(filterType) filterType.value = p.filterType || 'lowpass';
	if(cutoff){ cutoff.value = p.cutoff || 1000; if(cutVal) cutVal.textContent = cutoff.value; }
	if(delayTime) delayTime.value = p.delayTime || 0.15;
	if(delayFeedback) delayFeedback.value = p.delayFeedback || 0.3;
	// update snippet and any UI listeners
	updateCodePanel();
}

function saveToLibrary(optName){
	const preset = getCurrentPreset();
	preset.name = optName || (`preset-${(new Date()).toISOString().replace(/[:.]/g,'-')}`);
	const lib = loadLibrary();
	lib.push(preset);
	saveLibrary(lib);
	// if library UI exists, re-render
	if(typeof renderLibraryList === 'function') renderLibraryList();
	alert('Saved "' + preset.name + '" to library.');
}

function deleteFromLibrary(idx){
	const lib = loadLibrary();
	if(idx < 0 || idx >= lib.length) return;
	if(!confirm('Delete "' + (lib[idx].name || 'preset') + '"?')) return;
	lib.splice(idx,1);
	saveLibrary(lib);
	if(typeof renderLibraryList === 'function') renderLibraryList();
}

// generateSnippet / updateCodePanel used by the code panel
function generateSnippet(){
	const st = (sourceType && sourceType.value) ? sourceType.value : 'osc';
	const wf = (waveform && waveform.value) ? waveform.value : 'sine';
	const f = (freq && freq.value) ? freq.value : '440';
	const lvl = (level && level.value) ? level.value : '0.7';
	const a = (attack && attack.value) ? attack.value : '0.01';
	const d = (decay && decay.value) ? decay.value : '0.2';
	const s = (sustain && sustain.value) ? sustain.value : '0.6';
	const r = (release && release.value) ? release.value : '0.5';
	const len = (noteLength && noteLength.value) ? noteLength.value : '1.0';
	const ft = (filterType && filterType.value) ? filterType.value : 'lowpass';
	const co = (cutoff && cutoff.value) ? cutoff.value : '1000';
	const dt = (delayTime && delayTime.value) ? delayTime.value : '0.15';
	const df = (delayFeedback && delayFeedback.value) ? delayFeedback.value : '0.3';

	let code = '// Generated by Sound Designer\n';
	code += 'const ctx = new (window.AudioContext||window.webkitAudioContext)();\n\n';
	code += 'function makeNoiseBuffer(ctx){\n  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);\n  const d = buf.getChannelData(0);\n  for(let i=0;i<d.length;i++) d[i] = (Math.random()*2-1) * Math.pow(1 - i/d.length, 1);\n  return buf;\n}\n\n';
	code += 'function play(){\n  const now = ctx.currentTime;\n';
	code += `  const master = ctx.createGain(); master.gain.value = ${lvl}; master.connect(ctx.destination);\n`;
	code += `  const filter = ctx.createBiquadFilter(); filter.type = '${ft}'; filter.frequency.value = ${co}; filter.connect(master);\n`;
	code += `  const delay = ctx.createDelay(5.0); delay.delayTime.value = ${dt};\n`;
	code += `  const fb = ctx.createGain(); fb.gain.value = ${df}; delay.connect(fb); fb.connect(delay); delay.connect(master);\n`;
	code += '  filter.connect(delay);\n';
	if(st === 'noise'){
		code += '  const src = ctx.createBufferSource(); src.buffer = makeNoiseBuffer(ctx); src.loop = true;\n';
		code += '  const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(filter);\n';
	} else {
		code += `  const src = ctx.createOscillator(); src.type = '${wf}'; src.frequency.value = ${f};\n`;
		code += '  const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(filter);\n';
	}
	code += `  // ADSR\n  g.gain.setValueAtTime(0.00001, now);\n`;
	code += `  g.gain.linearRampToValueAtTime(1.0, now + ${a});\n`;
	code += `  g.gain.linearRampToValueAtTime(${s}, now + ${a} + ${d});\n`;
	code += `  g.gain.setValueAtTime(${s}, now + ${len});\n`;
	code += `  g.gain.linearRampToValueAtTime(0.00001, now + ${len} + ${r});\n\n`;
	code += '  if(src.start) src.start(now);\n';
	code += `  setTimeout(()=>{ try{ if(src.stop) src.stop(); }catch(e){} }, (${len} + ${r} + 0.1) * 1000);\n`;
	code += '}\n\nplay();\n';
	return code;
}

function updateCodePanel(){
	const el = document.getElementById('codeText');
	if(!el) return;
	el.value = generateSnippet();
}

// NEW: generate a JS snippet that contains all presets in the library and a small play helper
function generateLibrarySnippet(){
	const lib = loadLibrary() || [];
	// pretty JSON of presets
	const json = JSON.stringify(lib, null, 2);

	let out = "// Generated sound library (paste into a page)\n";
	out += "// 'presets' contains the saved presets and playPreset(i) plays one.\n\n";
	out += "const presets = " + json + ";\n\n";
	out += "async function playPreset(i){\n";
	out += "  const p = presets[i]; if(!p) return console.warn('No preset', i);\n";
	out += "  const ctx = new (window.AudioContext||window.webkitAudioContext)();\n";
	out += "  const now = ctx.currentTime;\n";
	out += "  const master = ctx.createGain(); master.gain.value = parseFloat(p.level || 0.7); master.connect(ctx.destination);\n";
	out += "  const filter = ctx.createBiquadFilter(); filter.type = p.filterType || 'lowpass'; filter.frequency.value = parseFloat(p.cutoff || 1000); filter.connect(master);\n";
	out += "  const delay = ctx.createDelay(5.0); delay.delayTime.value = parseFloat(p.delayTime || 0.15);\n";
	out += "  const fb = ctx.createGain(); fb.gain.value = parseFloat(p.delayFeedback || 0.3); delay.connect(fb); fb.connect(delay); delay.connect(master); filter.connect(delay);\n";
	out += "  const output = ctx.createGain(); output.connect(filter);\n";
	out += "  let src;\n";
	out += "  if(p.sourceType === 'noise'){\n";
	out += "    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = buf.getChannelData(0);\n";
	out += "    for(let j=0;j<d.length;j++) d[j] = (Math.random()*2-1) * Math.pow(1 - j/d.length, 1);\n";
	out += "    const bs = ctx.createBufferSource(); bs.buffer = buf; bs.loop = true; src = bs;\n";
	out += "  } else {\n";
	out += "    const osc = ctx.createOscillator(); osc.type = p.waveform || 'sine'; osc.frequency.value = parseFloat(p.freq || 440); src = osc;\n";
	out += "  }\n";
	out += "  const g = ctx.createGain(); g.gain.value = 0; src.connect(g); g.connect(output);\n";
	out += "  const a = parseFloat(p.attack || 0.01); const d = parseFloat(p.decay || 0.2); const s = parseFloat(p.sustain || 0.6); const r = parseFloat(p.release || 0.5); const len = parseFloat(p.noteLength || 1.0);\n";
	out += "  g.gain.setValueAtTime(0.00001, now);\n";
	out += "  g.gain.linearRampToValueAtTime(1.0, now + a);\n";
	out += "  g.gain.linearRampToValueAtTime(s, now + a + d);\n";
	out += "  g.gain.setValueAtTime(s, now + len);\n";
	out += "  g.gain.linearRampToValueAtTime(0.00001, now + len + r);\n";
	out += "  if(src.start) src.start(now);\n";
	out += "  setTimeout(()=>{ try{ if(src.stop) src.stop(); }catch(e){} }, (len + r + 0.1) * 1000);\n";
	out += "}\n\n";
	out += "// Example: playPreset(0); // plays first preset\n";
	return out;
}

// --- Visualizer helpers ---

function resizeVisualizer(){
	if(!visCanvas) return;
	const dpr = window.devicePixelRatio || 1;
	const rect = visCanvas.getBoundingClientRect();
	// set internal pixel size
	visCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
	visCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
	// reset transform and apply DPR scaling so drawing uses CSS px coordinates
	if(visCtx){
		visCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
		visCtx.clearRect(0, 0, rect.width, rect.height);
		visCtx.lineWidth = 2;
	}
	// prepare data buffer if analyser exists
	if(nodes && nodes.analyser){
		_visData = new Uint8Array(nodes.analyser.fftSize);
	}
}

// NEW: simple waveform visualizer start/stop (used by play/keyboard handlers)
function startVisualizer(){
	// NEW: debug checks
	if(!visCanvas || !visCtx){
		console.warn('startVisualizer: missing visCanvas or visCtx', {visCanvas, visCtx});
		return;
	}
	if(!nodes || !nodes.analyser){
		console.warn('startVisualizer: missing audio analyser (call createNodes first)', nodes);
		return;
	}
	if(_visAnim){
		if(_advDebug) console.debug('startVisualizer: already running');
		return;
	}
	_visData = new Uint8Array(nodes.analyser.fftSize);
	if(_advDebug) console.debug('startVisualizer: starting (buffer length)', _visData.length);
	function draw(){
		try { nodes.analyser.getByteTimeDomainData(_visData); } catch(e){ /* analyser may be gone */ }
		const rect = visCanvas.getBoundingClientRect();
		const w = rect.width;
		const h = rect.height;
		// clear using CSS pixels (context already scaled)
		visCtx.clearRect(0,0,w,h);
		// background
		visCtx.fillStyle = 'rgba(7,16,35,0.12)';
		visCtx.fillRect(0,0,w,h);

		// waveform
		visCtx.beginPath();
		visCtx.strokeStyle = '#7dd3fc';
		visCtx.lineWidth = 2;
		const len = _visData.length;
		for(let x=0; x<w; x++){
			const idx = Math.floor((x / w) * len);
			const v = (_visData[idx] / 128.0) - 1.0; // -1..1
			const y = (h/2) + v * (h/2) * 0.9;
			if(x===0) visCtx.moveTo(x, y); else visCtx.lineTo(x, y);
		}
		visCtx.stroke();

		// center line
		visCtx.beginPath();
		visCtx.strokeStyle = 'rgba(255,255,255,0.06)';
		visCtx.moveTo(0, h/2);
		visCtx.lineTo(w, h/2);
		visCtx.stroke();

		_visAnim = requestAnimationFrame(draw);
	}
	_visAnim = requestAnimationFrame(draw);
}

function stopVisualizer(){
	if(_visAnim){
		cancelAnimationFrame(_visAnim);
		_visAnim = null;
	}
	if(visCtx && visCanvas){
		const rect = visCanvas.getBoundingClientRect();
		visCtx.clearRect(0,0,rect.width, rect.height);
	}
}

// resize advanced canvas and (re)prepare analyser buffer
function resizeAdvancedVisualizer(){
	if(!visCanvas2) return;
	const dpr = window.devicePixelRatio || 1;
	const rect = visCanvas2.getBoundingClientRect();
	visCanvas2.width = Math.max(1, Math.floor(rect.width * dpr));
	visCanvas2.height = Math.max(1, Math.floor(rect.height * dpr));
	if(visCtx2){
		visCtx2.setTransform(dpr, 0, 0, dpr, 0, 0);
		visCtx2.clearRect(0,0,rect.width, rect.height);
	}
	if(nodes && nodes.analyser){
		_advData = new Uint8Array(nodes.analyser.frequencyBinCount);
	}
}

// Build/adjust shapes from current control values
function updateShapesFromControls(){
	if(!_advShapes) _advShapes = [];
	// Read controls safely (use defaults if not yet initialized)
	const f = freq ? parseFloat(freq.value) : 440;
	const lvl = level ? parseFloat(level.value) : 0.7;
	const a = attack ? parseFloat(attack.value) : 0.01;
	const d = decay ? parseFloat(decay.value) : 0.2;
	const s = sustain ? parseFloat(sustain.value) : 0.6;
	const r = release ? parseFloat(release.value) : 0.5;
	const len = noteLength ? parseFloat(noteLength.value) : 1.0;
	const co = cutoff ? parseFloat(cutoff.value) : 1000;
	const dt = delayTime ? parseFloat(delayTime.value) : 0.15;
	const df = delayFeedback ? parseFloat(delayFeedback.value) : 0.3;

	// map values to visual params:
	// - hue from freq (20..5000 -> 0..360)
	const hue = Math.round(((Math.log(Math.max(20, f)) - Math.log(20)) / (Math.log(5000) - Math.log(20))) * 360);
	// - size base from level
	const baseSize = 6 + lvl * 48;
	// - speed from attack & decay
	const speedMul = 0.5 + (a * 0.8) + (d * 0.2);
	// - rotation base from decay
	const rotBase = d * 3;
	// - spread from release
	const spread = 0.6 + (r / 5.0) * 2.5;
	// - count based on sustain (0..1) -> 6..48
	const count = Math.max(6, Math.round(6 + s * 42));

	// NEW: expanded shape types (surprise!)
	const types = ['circle','square','triangle','wave','hexagon','star','petal','ring'];

	// Rebuild shapes array if size changed signficantly
	if(_advShapes.length !== count){
		_advShapes = [];
		const rect = visCanvas2 ? visCanvas2.getBoundingClientRect() : {width:800,height:280};
		for(let i=0;i<count;i++){
			const t = types[i % types.length];
			const angle = Math.random() * Math.PI * 2;
			const size = baseSize * (0.6 + Math.random()*0.9);
			const x = rect.width * (0.08 + Math.random()*0.84);
			const y = rect.height * (0.14 + Math.random()*0.72);
			_advShapes.push({
				type: t,
				x: x,
				y: y,
				size: size,
				baseSize: baseSize,
				speed: (0.4 + Math.random()*1.6) * speedMul,
				dir: (Math.random() > 0.5 ? 1 : -1),
				angle: angle,
				rotation: (Math.random()*0.6 - 0.3) * rotBase,
				hue: (hue + Math.round((Math.random()*60)-30) + 360) % 360,
				alpha: 0.45 + Math.random() * 0.55,
				spread: spread,
				freqIndex: Math.floor((i / Math.max(1,count-1)) * Math.max(1, (nodes && nodes.analyser) ? (nodes.analyser.frequencyBinCount-1) : 32))
			});
		}
	} else {
		// update existing shapes params smoothly
		_advShapes.forEach((sh,i) => {
			sh.baseSize = baseSize;
			sh.speed = (0.4 + (i % 6) * 0.18) * speedMul;
			sh.rotation = (Math.random()*0.6 - 0.3) * rotBase;
			sh.hue = (hue + (i % 9) * 16 + 360) % 360;
			sh.spread = spread;
			sh.size = sh.baseSize * (0.6 + ((i%4)/4));
			if(typeof sh.alpha === 'undefined') sh.alpha = 0.45 + Math.random() * 0.55;
		});
	}
}

// start advanced visualizer animation
function startAdvancedVisualizer(){
	// ...existing sanity checks...
	// ensure sizes and buffers are correct before animating
	resizeAdvancedVisualizer();
	updateShapesFromControls();

	_advData = new Uint8Array(nodes.analyser.frequencyBinCount);

	// set nicer blend mode for additive glow
	try {
		visCtx2.globalCompositeOperation = 'lighter';
		visCtx2.imageSmoothingEnabled = true;
	} catch(e){ /* ignore if not supported */ }

	let last = performance.now();
	function frame(now){
		const dt = (now - last) / 1000;
		last = now;
		// read analyser freq data
		try { nodes.analyser.getByteFrequencyData(_advData); } catch(e) {}
		const rect = visCanvas2.getBoundingClientRect();
		const w = rect.width;
		const h = rect.height;
		// clear using CSS pixels (context already scaled in resize)
		visCtx2.clearRect(0,0,w,h);

		// stronger background so shapes contrast nicely
		visCtx2.fillStyle = 'rgba(7,12,22,0.08)';
		visCtx2.fillRect(0,0,w,h);

		// --- NEW: occasional burst when delay feedback is high ---
		const fbVal = (delayFeedback && delayFeedback.value) ? parseFloat(delayFeedback.value) : 0.0;
		if(fbVal > 0.7 && Math.random() < 0.018){
			_advShapes.push({
				type: 'ring',
				x: Math.random() * w,
				y: Math.random() * h,
				size: 12 + Math.random()*120,
				baseSize: 80,
				speed: 0.6 + Math.random()*1.2,
				dir: 0,
				angle: 0,
				rotation: 0.05,
				hue: Math.floor(Math.random()*360),
				alpha: 0.9,
				spread: 1,
				life: 1.0,
				freqIndex: Math.floor(Math.random() * Math.max(1,_advData.length-1))
			});
		}

		// animation: draw each shape influenced by analyser band energy
		_advShapes.forEach((sh, idx) => {
			// if shape is temporary burst, tick life
			if(typeof sh.life !== 'undefined') sh.life -= dt * 0.8;
			// analyser contribution (0..1)
			const band = Math.min(_advData.length-1, sh.freqIndex || 0);
			const energy = (_advData && _advData[band]) ? _advData[band] / 255 : 0;
			// move shape
			const mv = (sh.speed * (0.5 + energy * 1.6) * dt * 60) * (sh.dir || 1);
			sh.x += Math.cos(sh.angle + idx) * mv * 0.6;
			sh.y += Math.sin(sh.angle + idx*0.7) * mv * 0.4;
			sh.angle += (sh.rotation || 0) * dt;
			// keep inside bounds with wrap
			if(sh.x < -200) sh.x = w + 200;
			if(sh.x > w + 200) sh.x = -200;
			if(sh.y < -200) sh.y = h + 200;
			if(sh.y > h + 200) sh.y = -200;

			const size = (sh.size || sh.baseSize) * (1 + energy * 1.8) * (1 + (sh.life ? (1 - sh.life) * 2 : 0));
			const hue = sh.hue;
			const alpha = Math.min(1, (sh.alpha || 0.5) + energy * 0.9) * (sh.life ? Math.max(0.0, sh.life) : 1.0);

			visCtx2.save();
			visCtx2.translate(sh.x, sh.y);
			visCtx2.rotate(sh.angle);

			visCtx2.shadowColor = `hsla(${hue},85%,60%,${alpha})`;
			visCtx2.shadowBlur = 8 + energy * 40;
			visCtx2.globalAlpha = alpha;

			// draw by type (including new shapes)
			if(sh.type === 'circle'){
				visCtx2.fillStyle = `hsl(${hue},85%,55%)`;
				visCtx2.beginPath();
				visCtx2.arc(0,0,size,0,Math.PI*2);
				visCtx2.fill();
			} else if(sh.type === 'square'){
				visCtx2.fillStyle = `hsl(${hue},75%,60%)`;
				visCtx2.fillRect(-size/1.2, -size/1.2, size*1.8, size*1.8);
			} else if(sh.type === 'triangle'){
				visCtx2.fillStyle = `hsl(${hue},80%,58%)`;
				visCtx2.beginPath();
				visCtx2.moveTo(0, -size);
				visCtx2.lineTo(size*0.9, size*0.6);
				visCtx2.lineTo(-size*0.9, size*0.6);
				visCtx2.closePath();
				visCtx2.fill();
			} else if(sh.type === 'wave'){
				visCtx2.strokeStyle = `hsl(${hue},85%,65%)`;
				visCtx2.lineWidth = Math.max(1, size*0.08);
				visCtx2.beginPath();
				const segments = 18;
				for(let xi=0; xi<=segments; xi++){
					const t = xi / segments;
					const xx = (t-0.5) * size * 4;
					const yy = Math.sin((t*6 + now*0.003 + idx)*2 + energy*6) * size * 0.5 * (0.6 + (idx%3)*0.2);
					if(xi===0) visCtx2.moveTo(xx, yy); else visCtx2.lineTo(xx, yy);
				}
				visCtx2.stroke();
			} else if(sh.type === 'hexagon'){
				visCtx2.fillStyle = `hsl(${hue},78%,60%)`;
				visCtx2.beginPath();
				for(let k=0;k<6;k++){
					const ang = (Math.PI * 2 * k / 6) + Math.PI/6;
					const px = Math.cos(ang) * size;
					const py = Math.sin(ang) * size;
					if(k===0) visCtx2.moveTo(px,py); else visCtx2.lineTo(px,py);
				}
				visCtx2.closePath();
				visCtx2.fill();
			} else if(sh.type === 'star'){
				visCtx2.fillStyle = `hsl(${hue},88%,62%)`;
				visCtx2.beginPath();
				const spikes = 5;
				for(let s=0;s<spikes*2;s++){
					const r = (s % 2 === 0) ? size : size * 0.45;
					const ang = s * Math.PI / spikes;
					const px = Math.cos(ang) * r;
					const py = Math.sin(ang) * r;
					if(s===0) visCtx2.moveTo(px,py); else visCtx2.lineTo(px,py);
				}
				visCtx2.closePath();
				visCtx2.fill();
			} else if(sh.type === 'petal'){
				visCtx2.fillStyle = `hsl(${hue},70%,58%)`;
				for(let p=0;p<6;p++){
					visCtx2.rotate(Math.PI*2/6);
					visCtx2.beginPath();
					visCtx2.ellipse(size*0.5, 0, size*0.5, size*1.1, 0, 0, Math.PI*2);
					visCtx2.fill();
				}
			} else if(sh.type === 'ring'){
				visCtx2.strokeStyle = `hsl(${hue},85%,66%)`;
				visCtx2.lineWidth = Math.max(2, size*0.08);
				visCtx2.beginPath();
				visCtx2.arc(0,0,Math.abs(size),0,Math.PI*2);
				visCtx2.stroke();
			}

			visCtx2.restore();
		});

		// remove expired burst shapes
		_advShapes = _advShapes.filter(sh => (typeof sh.life === 'undefined') || (sh.life > 0));

		_advAnim = requestAnimationFrame(frame);
	}
	_advAnim = requestAnimationFrame(frame);

	if(_advDebug) console.debug('startAdvancedVisualizer: animation loop started with expanded shapes');
}

// stop advanced visualizer
function stopAdvancedVisualizer(){
	if(_advAnim){
		cancelAnimationFrame(_advAnim);
		_advAnim = null;
		if(_advDebug) console.debug('stopAdvancedVisualizer: stopped animation');
	}
	if(visCtx2 && visCanvas2){
		const rect = visCanvas2.getBoundingClientRect();
		visCtx2.clearRect(0,0,rect.width, rect.height);
	}
}

// ensure advanced visualizer updates when createNodes is called (analyser may be recreated)
const _origCreateNodes = createNodes;
createNodes = function(){
	_origCreateNodes();
	// re-create analyser buffers
	resizeAdvancedVisualizer();
	updateShapesFromControls();
};

// expose advanced visualizer functions for debugging
window._soundDesigner = Object.assign(window._soundDesigner || {}, {
	startAdvancedVisualizer,
	stopAdvancedVisualizer,
	updateShapesFromControls,
	// runtime debug toggle
	toggleAdvDebug: function(v){
		if(typeof v === 'boolean') _advDebug = v;
		else _advDebug = !_advDebug;
		console.debug('advanced visualizer debug:', _advDebug);
		return _advDebug;
	}
});

