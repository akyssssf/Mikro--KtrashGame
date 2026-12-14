import '@fontsource-variable/baloo-2';
import '@fontsource/patrick-hand';
import './style.css';
import * as THREE from 'three';
import { createRenderContext } from './core/renderer.js';
import { loadAssets } from './core/assets.js';
import { InputManager } from './core/input.js';
import { CameraRig } from './core/camera.js';
import { StateMachine } from './core/state.js';
import { Progress } from './core/progress.js';
import { Audio } from './core/audio.js';
import { loadPrefs, savePrefs } from './core/save.js';
import { bindBackButton, bindLifecycle, exitNativeApp, isNativeApp } from './core/platform.js';
import { Player } from './entities/player.js';
import { Cing } from './entities/cing.js';
import { Trail } from './entities/trail.js';
import { createSky } from './world/sky.js';
import { createOcean, HORIZON } from './world/ocean.js';
import { AreaManager } from './world/areaManager.js';
import { AREA_IDS } from './world/areaRegistry.js';
import { Interaction } from './systems/interaction.js';
import { Quests } from './systems/quests.js';
import { Inventory } from './systems/inventory.js';
import { SoilState } from './systems/soilState.js';
import { Effects } from './systems/effects.js';
import { moodOf } from './systems/soilHealth.js';
import { Hud } from './ui/hud.js';
import { DialogBox } from './ui/dialog.js';
import { Codex } from './ui/codex.js';
import { TimeUI } from './ui/timeUI.js';
import { SortGame } from './ui/minigameSort.js';
import { EndScreen } from './ui/endScreen.js';
import { SoilSection } from './world/soilSection.js';
import { anyMicro, captionFor, microLabel, rowsFor, villageAt } from './systems/projection.js';
import { simulate, sliderFromYears } from './systems/timeSim.js';
import { areaDamage } from './systems/soilHealth.js';
import { basketPanel, exitPanel, howToPanel, menuPanel, Overlay, pausePanel, recyclePanel } from './ui/panels.js';
import { playOpening, playSplash, TitleScreen } from './ui/titleScreen.js';
import { updateSeeThrough } from './world/seeThrough.js';
import { addRotateHint, isTouchDevice, mobileGate, TouchControls } from './ui/touchControls.js';

// Layar judul: kamera mendongak ke langit, lalu turun ke pose menu setelah diketuk.
const TITLE_TILT = 1.25;
const TITLE_DESCEND = 2.6;
import { h } from './ui/dom.js';
import { t, TEXT } from './data/dialogs.id.js';

class Game {
  constructor() {
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = createRenderContext(document.getElementById('app'));
    Object.assign(this, ctx);
    this.renderer.info.autoReset = false;
    this.input = new InputManager(this.renderer.domElement);
    this.rig = new CameraRig(this.camera);
    this.sky = createSky(this.scene);
    this.ocean = createOcean(this.scene);
    this.scene.fog = new THREE.Fog(HORIZON, 60, 210);
    this.prefs = loadPrefs();
    this.prefs.quality = ['auto', 'high', 'low'].includes(this.prefs.quality) ? this.prefs.quality : 'auto';
    this.autoDowngraded = false;
    this.lowFpsStrikes = 0;
    this.applyQuality();
    this.audio = new Audio(!!this.prefs.muted);
    this.progress = new Progress();
    this.soil = new SoilState(this.progress);
    this.quests = new Quests(this);
    this.inventory = new Inventory(this);
    this.effects = new Effects(this.scene);
    this.effects.reducedMotion = this.reducedMotion;
    this.interaction = new Interaction(this);
    this.areas = new AreaManager(this);

    this.player = new Player();
    this.player.reducedMotion = this.reducedMotion;
    this.cing = new Cing();
    this.cing.reducedMotion = this.reducedMotion;
    this.scene.add(this.player.group, this.cing.group);
    this.trail = new Trail(this.scene);
    this.trail.reducedMotion = this.reducedMotion;
    // Saat pemain melambai/melompat saat idle, Cing ikut melompat senang.
    this.player.onIdle = (name) => {
      if (name === 'wave' || name === 'hop') setTimeout(() => this.cing.trick('hop'), 300);
    };
    this.player.onStep = (pos, running) => {
      this.trail.step(pos, running);
      this.audio.step(this.collision?.onBridge(pos.x, pos.z) ? 'wood' : 'grass', running);
    };
    this.interaction.global = [this.#cingInteractable()];

    this.ui = {
      hud: new Hud(this),
      dialog: new DialogBox(this),
      codex: new Codex(this),
      time: new TimeUI(this),
      sort: new SortGame(this),
      end: new EndScreen(this),
      overlay: new Overlay('panel'),
      menu: new Overlay('menu-wrap'),
      howto: new Overlay('howto-wrap'),
      exit: new Overlay('exit-wrap'),
      title: new TitleScreen(),
    };
    this.ui.prompt = this.ui.hud.prompt;
    this.ui.fade = (on) => this.ui.hud.fade(on);
    this.ui.banner = (id) => this.ui.hud.banner(id);
    this.ui.clickMarker = (x, z) => this.effects.clickMarker(x, z);

    this.dialogQueue = [];
    this.shadowFocus = new THREE.Vector3();
    this.villageDisplay = null;
    this.showFps = new URLSearchParams(location.search).has('fps');
    this.fps = { frames: 0, time: 0, value: 0 };
    this.fsm = new StateMachine(this.#states());

    this.progress.on('change', (e) => this.#onProgress(e));
    // Layar sentuh: seret di area kosong memutar kamera (di desktop pakai tombol panah).
    this.input.on('drag', ({ dx, dy, type }) => {
      if (type === 'touch' && this.fsm.is('explore', 'timeGate')) this.rig.drag(dx * 1.3, dy * 1.3);
    });
    this.touch = isTouchDevice() ? new TouchControls(this.input) : null;
    this.input.on('zoom', ({ delta }) => {
      if (this.fsm.is('explore')) this.rig.zoom(delta);
    });
    this.input.on('tap', ({ x, y }) => {
      this.audio.unlock();
      if (this.fsm.is('explore')) this.interaction.handleTap(x, y);
    });
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: true });
    // Suara hover & klik untuk semua tombol UI.
    let hovered = null;
    document.addEventListener('pointerover', (e) => {
      const b = e.target.closest?.('.btn, .icon-btn, .codex-card');
      if (b && b !== hovered && !b.disabled) this.audio.hover();
      hovered = b;
    });
    document.addEventListener('click', (e) => {
      if (e.target.closest?.('.btn, .icon-btn, .codex-card')) this.audio.click();
    }, true);
    window.addEventListener('keydown', () => this.audio.unlock(), { once: true });
    window.addEventListener('beforeunload', () => this.progress.flush());
    bindLifecycle({
      onHide: () => {
        this.progress.flush();
        this.audio.setSuspended(true);
        this.input.clear();
      },
      onShow: () => {
        this.last = performance.now();
        this.audio.setSuspended(false);
      },
    });
    bindBackButton(() => this.handleBack());
  }

  #states() {
    return {
      loading: {},
      title: {
        enter: () => {
          this.audio.playMusic('main_theme');
          this.ui.hud.setVisible(false);
          this.player.group.visible = false;
          this.cing.group.visible = false;
          this.rig.tilt = TITLE_TILT;
          this.descend = null;
          this.ui.title.show(() => {
            this.audio.unlock();
            this.descend = { t: 0, dur: this.reducedMotion ? 0.6 : TITLE_DESCEND };
          }, this.reducedMotion);
        },
        update: (dt) => {
          this.rig.setOverride({ ...this.#menuPose(), smoothing: 50 });
          const d = this.descend;
          if (!d) return;
          d.t += dt;
          const k = Math.min(1, d.t / d.dur);
          // Ease in-out: mulai pelan, turun, lalu mendarat halus di pose menu.
          const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
          this.rig.tilt = TITLE_TILT * (1 - e);
          if (k >= 1) {
            this.rig.tilt = 0;
            this.fsm.set('menu');
          }
        },
      },
      menu: {
        enter: () => {
          this.audio.playMusic('main_theme');
          this.ui.hud.setVisible(false);
          this.player.group.visible = false;
          this.cing.group.visible = false;
          this.ui.menu.show(menuPanel({
            hasSave: this.hasSave,
            onContinue: () => this.#startGame(false),
            onNew: () => this.#startGame(true),
            onCodex: () => this.openCodex(),
            onHowTo: () => this.ui.howto.show(howToPanel({ onClose: () => this.#closeHowTo() })),
          }));
        },
        // Panel menu disembunyikan juga saat membuka Kartu Plastik (dulu bertumpuk).
        exit: () => { this.ui.menu.hide(); this.ui.howto.hide(); },
        update: () => {
          if (this.ui.howto.open && this.input.consume('pause')) this.#closeHowTo();
          // Fokus digeser ke kiri layar supaya pulau tampil di sebelah kanan panel menu.
          this.rig.setOverride(this.#menuPose());
        },
      },
      explore: {
        enter: () => {
          this.audio.playMusic('desa_ceria');
          this.ui.hud.setVisible(true);
          this.rig.clearOverride();
          this.player.group.visible = true;
          this.cing.group.visible = true;
          this.renderer.domElement.focus({ preventScroll: true });
        },
        exit: () => this.ui.prompt.hide(),
        update: (dt) => this.#updateExplore(dt),
      },
      dialog: {
        enter: (prev, { lines, vars, onDone }) => {
          this.ui.prompt.hide();
          this.ui.dialog.start(lines, vars, () => {
            this.fsm.set('explore');
            onDone?.();
          });
        },
        update: (dt) => {
          this.ui.dialog.update(dt);
          if (this.input.consume('interact')) this.ui.dialog.advance();
          if (this.input.consume('pause')) this.ui.dialog.finish();
        },
      },
      panel: {
        enter: (prev, { content }) => {
          this.ui.hud.setVisible(false);
          this.ui.overlay.show(content);
        },
        exit: () => this.ui.overlay.hide(),
        update: () => {
          if (this.input.consume('pause') || this.input.consume('inventory')) this.fsm.set('explore');
        },
      },
      codex: {
        enter: (prev) => {
          this.codexReturn = prev === 'codex' ? this.codexReturn : prev;
          this.ui.hud.setVisible(false);
          this.ui.codex.show();
        },
        exit: () => this.ui.codex.hide(),
        update: (dt) => {
          this.ui.codex.update(dt);
          if (this.input.consume('pause') || this.input.consume('codex')) this.closeCodex();
        },
      },
      timeGate: {
        enter: (prev, { opts, pose, onExit }) => {
          this.ui.hud.setVisible(false);
          this.audio.playMusic('desa_ceria', { rate: 0.88 });
          this.timeExit = onExit;
          this.rig.setOverride({ smoothing: 2.5, ...pose });
          this.ui.time.start(opts);
        },
        exit: () => {
          this.ui.time.close();
          this.rig.clearOverride();
          this.timeExit?.();
          this.timeExit = null;
        },
        update: (dt) => {
          this.ui.time.update(dt);
          this.#arrowCamera(dt);
          if (this.input.consume('pause')) this.ui.time.finish();
          else if (this.input.consume('interact')) this.ui.time.togglePlay();
        },
      },
      minigame: {
        enter: (prev, { items }) => {
          this.ui.hud.setVisible(false);
          this.audio.playMusic('main_theme', { rate: 1.06 });
          this.ui.sort.start(items, this.progress.data.sortSessions);
        },
        exit: () => this.ui.sort.stop(),
        update: (dt) => this.ui.sort.update(dt),
      },
      ending: {
        enter: (prev, { health }) => {
          this.audio.playMusic('main_theme');
          const hub = this.areas.current;
          hub.overrideHealth = health;
          this.ui.hud.setVisible(false);
          this.rig.setOverride({ focus: new THREE.Vector3(0, 0, -1), distance: 34, pitch: 0.55, yaw: this.rig.yaw, smoothing: 1.5 });
          this.ui.end.show(health, {
            onContinue: () => this.fsm.set('explore'),
            onReplay: () => { this.ui.end.hide(); this.#startGame(true); },
          });
        },
        exit: () => {
          this.ui.end.hide();
          this.areas.current.overrideHealth = null;
          this.areas.current.visuals.setMicro(0);
          this.rig.clearOverride();
        },
        update: (dt) => { this.rig.override.yaw += dt * 0.06; },
      },
      pause: {
        enter: () => {
          this.ui.hud.setVisible(false);
          this.#showPause();
        },
        exit: () => this.ui.overlay.hide(),
        update: () => { if (this.input.consume('pause')) this.fsm.set('explore'); },
      },
    };
  }

  #showPause() {
    const q = this.quests.active;
    const qText = TEXT.quests[q.id];
    const quest = {
      title: qText.title,
      objectives: this.quests.objectives().map((o) => ({ text: qText.objectives[o.id], done: o.done, have: o.have, need: o.need })),
    };
    this.ui.overlay.show(pausePanel({
      quest,
      muted: this.audio.muted,
      quality: this.prefs.quality,
      saveOk: this.progress.saveOk,
      onResume: () => this.fsm.set('explore'),
      onCodex: () => this.openCodex(),
      onMute: () => { this.toggleMute(); this.#showPause(); },
      onQuality: () => { this.cycleQuality(); this.#showPause(); },
      onMenu: () => {
        this.progress.flush();
        this.resumeArea = this.progress.data.area;
        this.fsm.set('menu');
      },
    }));
  }

  // Fokus digeser ke kiri layar supaya pulau tampil di sebelah kanan panel menu.
  #menuPose() {
    const yaw = this.time * 0.04;
    const shift = window.innerWidth > 900 ? 14 : 0;
    const focus = new THREE.Vector3(-Math.cos(yaw) * shift, 0, Math.sin(yaw) * shift);
    return { focus, distance: 58, pitch: 0.5, yaw, smoothing: 2 };
  }

  // Dipanggil setelah font dan aset 3D siap.
  boot(loading) {
    this.fsm.set('loading');
    this.hasSave = this.progress.load();
    this.resumeArea = this.progress.data.area;
    this.areas.enter('hub');
    this.#placeCing();
    this.ui.hud.refresh();
    loading.remove();
    this.last = performance.now();
    this.time = 0;
    requestAnimationFrame((n) => this.#frame(n));
    this.fsm.set('title');
  }

  async #startGame(fresh) {
    if (this.starting) return;
    this.audio.unlock();
    if (fresh) {
      // Video pembuka cerita sebelum main baru.
      this.starting = true;
      this.ui.menu.hide();
      // Lagu menu tetap berjalan; opening hanya menambah narasi.
      await playOpening({ audio: this.audio, reducedMotion: this.reducedMotion });
      this.starting = false;
    }
    this.hasSave = true;
    this.progress.active = true;
    if (fresh) {
      this.progress.reset();
      this.areas.reset();
    }
    const areaId = fresh ? 'hub' : this.resumeArea ?? 'hub';
    this.areas.enter(areaId, areaId === 'hub' ? null : 'hub');
    this.#placeCing();
    this.#onProgress({ kind: 'resume' });
    this.fsm.set('explore');
    this.ui.banner(areaId);
    if (!this.progress.flag('talked_cing')) this.toast(t('toast.findCing'), 'info', 4000);
  }

  #placeCing() {
    const following = this.progress.flag('talked_cing');
    this.cing.following = following;
    if (!following && this.areas.current?.id === 'hub') {
      const c = this.areas.current.data.cing;
      this.cing.position.set(c.x, 0, c.z);
      this.cing.heading = Math.PI * 0.8;
    }
  }

  #cingInteractable() {
    return {
      id: 'cing',
      kind: 'npc',
      position: this.cing.position,
      height: 1.9,
      range: 2.4,
      enabled: () => this.cing.group.visible,
      prompt: () => ({ verb: t('prompts.talk') }),
      action: () => {
        if (!this.progress.flag('talked_cing')) {
          this.say('cingWaiting', {}, () => {
            this.progress.setFlag('talked_cing');
            this.cing.following = true;
          });
        } else {
          this.sayLines(TEXT.dialogs.cingIdle[this.quests.activeId]);
        }
      },
    };
  }

  say(key, vars = {}, onDone) { this.sayLines(TEXT.dialogs[key], vars, onDone); }

  sayLines(lines, vars = {}, onDone) {
    if (!lines?.length) { onDone?.(); return; }
    if (!this.fsm.is('explore')) {
      this.dialogQueue.push({ lines, vars, onDone });
      return;
    }
    this.fsm.set('dialog', { lines, vars, onDone });
  }

  toast(msg, kind, ms) { this.ui.hud.toast(msg, kind, ms); }

  pickTrash(trash, area) { this.inventory.pick(trash, area); }

  giveTool(tool) {
    if (!this.progress.giveTool(tool)) return;
    this.audio.tool();
    this.effects.confetti(this.player.position);
    const special = { jaring: 'toast.netGot', lensa: 'toast.lensGot', pencapit: 'toast.grabberGot' }[tool];
    if (tool === 'tasKain') this.toast(t('toast.bagGot', { max: this.progress.capacity }), 'ok', 4000);
    else this.toast(special ? t(special) : t('toast.newTool', { tool: t(`tools.${tool}`) }), 'ok', 4000);
  }

  #closeHowTo() {
    this.ui.howto.hide();
    this.ui.menu.el.querySelector('.how-btn')?.focus({ preventScroll: true });
  }

  openCodex() {
    this.audio.unlock();
    this.fsm.set('codex');
  }

  closeCodex() {
    const back = this.codexReturn;
    if (back === 'menu') this.fsm.set('menu');
    else if (back === 'pause') this.fsm.set('pause');
    else this.fsm.set('explore');
  }

  openBasket() {
    if (!this.fsm.is('explore') && !this.fsm.is('panel')) return;
    const render = () => basketPanel({
      items: this.inventory.items(),
      capacity: this.progress.capacity,
      onDump: (gid) => { this.inventory.dump(gid); this.fsm.set('explore'); },
      onClose: () => this.fsm.set('explore'),
    });
    this.fsm.set('panel', { content: render() });
  }

  openRecycle() {
    const render = () => recyclePanel({
      items: this.inventory.items(),
      onReuse: (gid) => { this.inventory.reuse(gid); this.ui.overlay.show(render()); },
      onSort: () => this.startSort(),
      onClose: () => this.fsm.set('explore'),
    });
    this.fsm.set('panel', { content: render() });
    if (!this.progress.flag('recycleIntro')) {
      this.progress.setFlag('recycleIntro');
      this.dialogQueue.push({ lines: TEXT.dialogs.recycleIntro, vars: {} });
    }
  }

  pause() { if (this.fsm.is('explore')) this.fsm.set('pause'); }

  handleBack() {
    const openingSkip = document.querySelector('#opening .skip');
    if (openingSkip) { openingSkip.click(); return; }
    if (document.getElementById('splash')) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' }));
      return;
    }
    if (this.ui.exit.open) { this.ui.exit.hide(); return; }

    const showExit = () => this.ui.exit.show(exitPanel({
      onConfirm: () => { this.progress.flush(); exitNativeApp(); },
      onCancel: () => this.ui.exit.hide(),
    }));

    if (this.fsm.is('menu')) {
      if (this.ui.howto.open) { this.#closeHowTo(); return; }
      const confirmBox = this.ui.menu.el.querySelector('.confirm')?.parentElement;
      if (confirmBox && !confirmBox.classList.contains('hidden')) {
        confirmBox.querySelector('button.ghost')?.click();
        return;
      }
      showExit();
      return;
    }
    if (this.fsm.is('title')) { showExit(); return; }
    if (this.fsm.is('explore')) { this.pause(); return; }
    if (this.fsm.is('pause')) { this.fsm.set('explore'); return; }
    if (this.fsm.is('codex')) { this.closeCodex(); return; }
    if (this.fsm.is('panel')) { this.fsm.set('explore'); return; }
    if (this.fsm.is('dialog')) { this.ui.dialog.finish(); return; }
    if (this.fsm.is('timeGate')) { this.ui.time.finish(); return; }
    if (this.fsm.is('minigame')) {
      if (!this.ui.sort.done) this.ui.sort.finish(true);
      else this.ui.sort.result.querySelector('.cta button')?.click();
      return;
    }
    if (this.fsm.is('ending')) this.fsm.set('explore');
  }

  // Gerbang Waktu (global): proyeksi desa. Dunia asli dikembalikan saat ditutup.
  openTimeGate(confirmedFinal = false) {
    if (!this.progress.flag('gateIntro')) {
      this.progress.setFlag('gateIntro');
      this.say('gateIntro', {}, () => this.openTimeGate());
      return;
    }
    const final = this.quests.activeId === 'pulang' || this.progress.flag('finalGate');
    if (this.quests.activeId === 'pulang' && !confirmedFinal) {
      this.say('gateFinal', {}, () => this.openTimeGate(true));
      return;
    }
    const hub = this.areas.current;
    const all = AREA_IDS.flatMap((id) => this.soil.projectionEntries(id));
    this.section ??= new SoilSection();
    this.section.setEntries([...all].sort((a, b) => Number(b.buried) - Number(a.buried)));
    let explained = this.progress.flag('microExplained');
    const opts = {
      title: t('time.gateTitle'),
      note: t('time.gateNote'),
      maxYears: 1000,
      jumps: [1, 10, 50, 100, 500, 1000],
      inset: true,
      playSeconds: 22,
      onTime: (years) => {
        const v = villageAt(this.soil, years);
        hub.overrideHealth = v.health;
        hub.visuals.setMicro(v.micro / 8);
        this.section.apply(years, v.health);
        let note = null;
        if (!explained && anyMicro(all, years)) {
          explained = true;
          this.progress.setFlag('microExplained');
        }
        if (explained && anyMicro(all, years)) note = t('time.microExplain');
        return { health: v.health, micro: microLabel(v.micro), rows: rowsFor(all, years), caption: captionFor(all, years), note };
      },
      onClose: () => this.fsm.set('explore'),
      // Gerbang final: berhenti di 100 tahun lalu tampilkan layar akhir.
      onEnd: final && confirmedFinal ? () => this.#finishSlice() : null,
    };
    this.fsm.set('timeGate', {
      opts,
      pose: { focus: new THREE.Vector3(0, 0, -1), distance: 38, pitch: 0.8 },
      onExit: () => {
        hub.overrideHealth = null;
        hub.visuals.setMicro(0);
      },
    });
    if (final && confirmedFinal) this.ui.time.playTo(sliderFromYears(100));
  }

  #finishSlice() {
    const v = villageAt(this.soil, 100);
    this.progress.setFlag('finalGate');
    this.audio.questDone();
    this.fsm.set('ending', { health: v.health });
    this.areas.current.visuals.setMicro(v.micro / 8);
  }

  startSort() {
    const items = this.inventory.items();
    if (!items.length) {
      this.toast(t('toast.nothingToSort'), 'info');
      return;
    }
    this.fsm.set('minigame', { items });
  }

  endSort({ completed, accuracy }) {
    if (completed) this.progress.finishSort(accuracy);
    this.fsm.set('explore');
  }

  // Lensa Waktu (lokal): memajukan waktu sungguhan di lingkaran kecil. targets: [{ typeId, D, organic, apply(years) }]
  openLens(area, lens, targets, onClose) {
    const entries = targets.map((x) => ({ ...x, type: x.typeId, w: x.organic ? 0 : x.w, key: x.key, code: x.code }));
    const base = areaDamage(this.soil.areaInput(area.id));
    lens.setActive(true);
    this.audio.whoosh();
    const opts = {
      title: t('time.lensTitle'),
      note: t('time.lensNote'),
      maxYears: 50,
      jumps: [1 / 12, 0.5, 1, 10, 50],
      inset: false,
      playSeconds: 10,
      closeLabel: t('time.done'),
      onTime: (years) => {
        for (const x of targets) x.apply(years);
        const sim = simulate(entries, years, { baseDamage: base });
        return { health: sim.health, micro: microLabel(sim.micro), rows: rowsFor(entries, years), caption: captionFor(entries, years, 'time.lensCaptionStart') };
      },
      onClose: (reached) => {
        this.fsm.set('explore');
        onClose?.(reached);
      },
    };
    this.fsm.set('timeGate', {
      opts,
      pose: { focus: lens.center.clone().setY(0.8), distance: 10, pitch: 0.75 },
      onExit: () => lens.setActive(false),
    });
    if (!this.progress.flag('lensIntro')) {
      this.progress.setFlag('lensIntro');
      this.toast(t('toast.lensIntro'), 'info', 4000);
    }
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.prefs.muted = this.audio.muted;
    savePrefs(this.prefs);
    this.toast(this.audio.muted ? t('toast.muted') : t('toast.unmuted'), 'info', 1200);
    this.ui.hud.refresh();
  }

  applyQuality() {
    const lowRam = (navigator.deviceMemory ?? 8) <= 4;
    const useLow = this.prefs.quality === 'low' || (this.prefs.quality === 'auto' && (lowRam || this.autoDowngraded));
    this.setLowQuality(useLow);
  }

  cycleQuality() {
    const order = ['auto', 'high', 'low'];
    const idx = order.indexOf(this.prefs.quality);
    this.prefs.quality = order[(idx + 1) % order.length];
    this.autoDowngraded = false;
    this.lowFpsStrikes = 0;
    savePrefs(this.prefs);
    this.applyQuality();
  }

  onAreaEntered(id) {
    this.#placeCing();
    const key = `enter_${id}`;
    if (TEXT.dialogs[key] && !this.progress.flag(`seen_${key}`)) {
      this.progress.setFlag(`seen_${key}`);
      this.say(key);
    }
  }

  #onProgress(e) {
    if (e.kind === 'reset' || e.kind === 'load') return;
    const done = this.quests.check();
    if (done.length) {
      this.audio.questDone();
      this.effects.confetti(this.player.position);
    }
    for (const id of done) {
      const key = `done_${id}`;
      if (TEXT.dialogs[key]) this.dialogQueue.push({ lines: TEXT.dialogs[key], vars: {} });
    }
    this.player.setTools(this.progress.data.tools);
    this.player.setBasketLevel(this.progress.basket.length, this.progress.capacity);
    this.ui.hud.refresh();
  }

  // Kamera diputar dengan tombol panah (seret mouse tidak lagi memutar kamera).
  #arrowCamera(dt) {
    const i = this.input;
    const x = (i.down('camRight') ? 1 : 0) - (i.down('camLeft') ? 1 : 0);
    const y = (i.down('camUp') ? 1 : 0) - (i.down('camDown') ? 1 : 0);
    this.rig.keyRotate(x, y, dt);
  }

  #updateExplore(dt) {
    const inp = this.input;
    if (inp.consume('pause')) { this.pause(); return; }
    if (inp.consume('codex')) { this.openCodex(); return; }
    if (inp.consume('inventory')) { this.openBasket(); return; }
    if (inp.consume('rotateLeft')) this.rig.rotate(-1);
    if (inp.consume('rotateRight')) this.rig.rotate(1);
    this.#arrowCamera(dt);
    if (this.dialogQueue.length && !this.areas.busy) {
      const d = this.dialogQueue.shift();
      this.fsm.set('dialog', d);
      return;
    }
    const speed = this.player.update(dt, inp, this.rig, this.collision, !this.areas.busy);
    this.rig.follow(this.player.position, this.player.heading, speed);
    this.interaction.update(!this.areas.busy);
    if (inp.consume('interact')) this.interaction.interact();
  }

  #frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const inp = this.input;
    this.touch?.setVisible(this.fsm.is('explore'));
    if (inp.consume('mute')) this.toggleMute();
    if (inp.consume('fps')) this.showFps = !this.showFps;
    if (this.ui.exit.open) {
      if (inp.consume('pause')) this.ui.exit.hide();
      inp.endFrame();
      requestAnimationFrame((n) => this.#frame(n));
      return;
    }

    this.fsm.update(dt);
    if (!this.fsm.is('explore')) this.player.update(dt, inp, this.rig, this.collision, false);

    const area = this.areas.current;
    if (area) {
      area.update(dt, this.time);
      const ah = area.updateHealth(dt);
      const vTarget = this.soil.village();
      this.villageDisplay = this.villageDisplay === null ? vTarget : vTarget + (this.villageDisplay - vTarget) * Math.exp(-1.6 * dt);
      this.ui.hud.setHealth(area.id, ah, this.villageDisplay);
      this.cing.setHealth(ah);
      this.moodTimer = (this.moodTimer ?? 0) - dt;
      if (this.moodTimer <= 0) {
        this.moodTimer = 0.4;
        this.audio.setMusicMood(area.overrideHealth ?? ah, this.fsm.is('timeGate'));
      }
      this.cing.setMood(moodOf(ah));
    }
    this.cing.setAlert(!this.progress.flag('talked_cing') || this.dialogQueue.length > 0);
    this.cing.update(dt, this.time, this.player, this.collision);
    // Naik ke lantai jembatan (halus), turun lagi di tanah.
    if (area) {
      for (const who of [this.player, this.cing]) {
        const y = area.groundHeight(who.position.x, who.position.z);
        who.position.y += (y - who.position.y) * Math.min(1, dt * 14);
      }
    }
    this.effects.update(dt);
    this.trail.update(dt, this.player, this.fsm.is('explore') && this.player.runK > 0.5, this.camera);
    this.sky.update(dt);
    this.ocean.update(dt);
    this.rig.update(dt);
    // Objek yang menutupi pemain dibuat tembus pandang (bukan kamera maju).
    this.seeThroughAt = (this.seeThroughAt ?? new THREE.Vector3()).copy(this.player.position).setY(this.player.position.y + 1.1);
    updateSeeThrough(this.camera, this.renderer, this.seeThroughAt, this.player.group.visible && !this.rig.override);
    // Kotak bayangan digeser ke depan kamera, karena kamera rendah melihat jauh ke depan.
    const ahead = 7;
    this.shadowFocus.set(this.rig.focus.x - Math.sin(this.rig.yaw) * ahead, 0, this.rig.focus.z - Math.cos(this.rig.yaw) * ahead);
    this.followShadow(this.shadowFocus);

    this.renderer.info.reset();
    if (this.fsm.is('minigame')) this.renderer.render(this.ui.sort.scene, this.ui.sort.camera);
    else this.renderer.render(this.scene, this.camera);
    if (this.fsm.is('timeGate') && this.ui.time.opts?.inset && this.section) {
      const rect = this.ui.time.inset.getBoundingClientRect();
      if (rect.width > 10) this.section.render(this.renderer, rect, this.time);
    }
    this.#fpsTick(dt);
    inp.endFrame();
    requestAnimationFrame((n) => this.#frame(n));
  }

  #fpsTick(dt) {
    const f = this.fps;
    f.frames += 1;
    f.time += dt;
    if (f.time >= 0.5) {
      f.value = f.frames / f.time;
      f.frames = 0;
      f.time = 0;
      if (this.prefs.quality === 'auto' && !this.autoDowngraded && this.fsm.is('explore')) {
        if (f.value > 0 && f.value < 28) {
          this.lowFpsStrikes += 1;
          if (this.lowFpsStrikes >= 6) {
            this.autoDowngraded = true;
            this.applyQuality();
          }
        } else {
          this.lowFpsStrikes = 0;
        }
      }
      if (this.showFps) this.ui.hud.setFps(t('hud.fps', { fps: f.value.toFixed(0), calls: this.renderer.info.render.calls }));
      else this.ui.hud.hideFps();
    }
  }
}

// Font dan aset 3D dimuat dulu, baru dunia dibangun.
async function start() {
  const bar = h('i');
  const label = h('p', {}, t('game.loading'));
  const loading = h('div', { id: 'loading' },
    h('div', { class: 'loading-card' },
      h('div', { class: 'bar', role: 'progressbar', 'aria-label': t('game.loading') }, bar),
      label,
    ));
  document.body.append(loading);
  // Aset dimuat di belakang layar selama logo UNS & studio tampil.
  const fonts = Promise.race([
    Promise.all([
      document.fonts.load('800 58px "Baloo 2 Variable"'),
      document.fonts.load('400 32px "Patrick Hand"'),
    ]),
    new Promise((r) => setTimeout(r, 2000)),
  ]).catch(() => {});
  const assets = loadAssets((k) => { bar.style.width = `${Math.round(k * 100)}%`; });
  if (isTouchDevice() && !isNativeApp()) {
    addRotateHint();
    await mobileGate();
  }
  await playSplash();
  await Promise.all([fonts, assets]);
  const game = new Game();
  // Tunggu musik selesai didekode, supaya klik pertama di menu langsung memutar lagu.
  await game.audio.preloading;
  game.boot(loading);
  if (import.meta.env.DEV) window.__game = game;
}
start();
