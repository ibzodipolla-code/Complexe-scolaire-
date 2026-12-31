import { h, replaceContent } from '../core/dom.js';
import { Copy, Download, FileText, MessagesSquare, Mic, Paperclip, Pause, Play, Send, Trash2, Users, X } from '../core/icons.js';
import { handleFirestoreError, onSnapshot, OperationType } from '../lib/firebase.js';
import { blobToDataUrl, compressChatImageToWebp } from '../lib/imageWebp.js';
import { createSchoolFileUrl, isSafeMediaUrl, sanitizeDownloadName, uploadStaffAttachment } from '../lib/storage.js';
import {
  conversationKey,
  deleteStaffMessage,
  fetchStaff,
  fileLabel,
  formatClock,
  formatDayLabel,
  formatDuration,
  GENERAL,
  loadHiddenIds,
  loadHistory,
  loadUnread,
  messageInConversation,
  newId,
  saveHiddenIds,
  saveHistory,
  saveUnread,
  sendStaffMessage,
  staffMessagesQuery,
} from '../lib/chat.js';
import { openModal, UserAvatar } from '../components/ui.js';

const ACCEPTED = 'image/*,video/*,audio/*,.pdf,.doc,.docx';
const MAX_DIRECT_MEDIA_BYTES = 560 * 1024;
const MAX_DIRECT_DATA_CHARS = 780_000;

function isImageMessage(msg) {
  if (msg.mimeType?.startsWith('image/')) return true;
  if (msg.path?.startsWith('data:image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(msg.fileName ?? '');
}

function isVideoMessage(msg) {
  if (msg.mimeType?.startsWith('video/')) return true;
  if (msg.path?.startsWith('data:video/')) return true;
  return /\.(mp4|webm|mov|m4v|ogg)$/i.test(msg.fileName ?? '');
}

function readAudioDuration(url) {
  return new Promise((resolve) => {
    const audio = new Audio();
    const done = (secs) => {
      audio.removeAttribute('src');
      resolve(secs);
    };
    const timer = window.setTimeout(() => done(1), 1500);
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const d = audio.duration;
      done(Number.isFinite(d) && d > 0 ? Math.max(1, Math.round(d)) : 1);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      done(1);
    };
    audio.src = url;
  });
}

function formatMicError(err) {
  const name = err instanceof DOMException ? err.name : err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Micro bloqué : autorisez l’accès au micro dans votre navigateur.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Aucun microphone détecté sur cet appareil.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Le microphone est déjà utilisé par une autre application.';
  }
  return 'Micro inaccessible sur cet appareil.';
}

function createAudioRecorder(stream) {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
  const mimeType =
    typeof MediaRecorder.isTypeSupported === 'function'
      ? candidates.find((type) => MediaRecorder.isTypeSupported(type))
      : undefined;

  const attempts = [
    mimeType ? { mimeType, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 },
    mimeType ? { mimeType } : undefined,
    undefined,
  ];
  let lastError;
  for (const options of attempts) {
    try {
      const recorder = options ? new MediaRecorder(stream, options) : new MediaRecorder(stream);
      return { recorder, mimeType: recorder.mimeType || mimeType };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('MediaRecorder non pris en charge');
}

export function createMessengerView({ profile, onConversationChange = null }) {
  const root = h('div', { className: 'msgr' });
  let alive = true;
  let people = null;
  let messages = loadHistory(profile.id);
  let active = GENERAL;
  let chatOpen = false;
  let unread = loadUnread(profile.id);
  let hiddenIds = loadHiddenIds(profile.id);
  let staffSearch = '';
  let previewImage = null;
  let selectedMessage = null;
  let toast = null;
  let sendError = null;

  // Composer state
  let textDraft = '';
  let composerError = null;
  let audioFallback = false;
  let busy = false;
  let recording = false;
  let seconds = 0;

  let recorder = null;
  let chunks = [];
  let startedAt = 0;
  let recTimer = null;
  let stream = null;
  let cancelled = false;
  let toastTimer = null;

  const pendingIds = new Set();
  const deletedIds = new Set();
  const mediaCache = new Map();
  let unsubSnapshot = null;

  function showToast(label) {
    toast = label;
    if (toastTimer) window.clearTimeout(toastTimer);
    render();
    toastTimer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2200);
  }

  function notifyConversation() {
    if (!chatOpen) {
      onConversationChange?.(null);
      return;
    }
    const label = active === GENERAL
      ? 'Canal général'
      : people?.find((p) => p.id === active)?.full_name ?? 'Discussion';
    onConversationChange?.(label);
  }

  function conversationFor(personId) {
    return personId === GENERAL ? GENERAL : conversationKey(profile.id, personId);
  }

  function visibleMessages() {
    const hiddenSet = new Set(hiddenIds);
    return messages.filter((msg) => !hiddenSet.has(msg.id));
  }

  function lastFor(conv, list) {
    let found;
    for (const msg of list) {
      if (messageInConversation(profile.id, conv, msg)) found = msg;
    }
    return found;
  }

  function previewOf(msg) {
    if (!msg) return '';
    if (msg.kind === 'text') return msg.text ?? '';
    if (msg.kind === 'voice') return 'Message vocal';
    if (isImageMessage(msg)) return 'Photo';
    if (isVideoMessage(msg)) return 'Vidéo';
    return fileLabel(msg);
  }

  function canDeleteMessage(msg) {
    if (isImageMessage(msg)) return profile.role === 'admin';
    return true;
  }

  function canDeleteForEveryone(msg) {
    if (isImageMessage(msg)) return profile.role === 'admin';
    return msg.from === profile.id || profile.role === 'admin';
  }

  function pushMessage(msg) {
    sendError = null;
    pendingIds.add(msg.id);
    if (!messages.some((item) => item.id === msg.id)) {
      messages = [...messages, msg];
      saveHistory(profile.id, messages);
    }
    render();

    void sendStaffMessage(msg)
      .then((docId) => {
        pendingIds.delete(msg.id);
        if (deletedIds.has(msg.id)) {
          deletedIds.delete(msg.id);
          void deleteStaffMessage(docId, msg.path).catch(() => undefined);
          return;
        }
        const withoutTemp = messages.filter((item) => item.id !== msg.id && item.id !== docId);
        messages = [...withoutTemp, { ...msg, id: docId }].sort((a, b) => a.at - b.at);
        saveHistory(profile.id, messages);
        if (alive) render();
      })
      .catch(() => {
        pendingIds.delete(msg.id);
        messages = messages.filter((item) => item.id !== msg.id);
        saveHistory(profile.id, messages);
        sendError = 'Le message n’a pas pu être envoyé. Vérifiez votre connexion.';
        if (alive) render();
      });
  }

  function resolveMediaUrl(path, onLoaded) {
    if (!path) return null;
    if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) {
      return isSafeMediaUrl(path) ? path : null;
    }
    if (mediaCache.has(path)) return mediaCache.get(path);
    void createSchoolFileUrl(path).then((url) => {
      const safe = url && isSafeMediaUrl(url) ? url : null;
      mediaCache.set(path, safe);
      if (alive) onLoaded(safe);
    });
    return null;
  }

  function buildFileBubble(msg) {
    const slot = h('span');
    const image = isImageMessage(msg);
    const video = !image && isVideoMessage(msg);

    function draw(url) {
      if (image) {
        if (!url) {
          replaceContent(slot, h('div', { className: 'bubble-media-loading' }, 'Chargement de l’image…'));
          return;
        }
        replaceContent(
          slot,
          h(
            'button',
            {
              type: 'button',
              className: 'bubble-media-btn',
              'aria-label': 'Agrandir l’image',
              onClick: (e) => {
                e.stopPropagation();
                previewImage = { src: url, name: msg.fileName ?? 'Image' };
                render();
              },
            },
            h('img', { className: 'bubble-media-img', src: url, alt: msg.fileName ?? 'Image' }),
          ),
        );
        return;
      }

      if (video) {
        if (!url) {
          replaceContent(slot, h('div', { className: 'bubble-media-loading' }, 'Chargement de la vidéo…'));
          return;
        }
        replaceContent(
          slot,
          h(
            'div',
            { className: 'bubble-media-video-wrap', onClick: (e) => e.stopPropagation() },
            h('video', { className: 'bubble-media-video', src: url, controls: true, playsInline: true, preload: 'metadata' }),
          ),
        );
        return;
      }

      replaceContent(
        slot,
        h(
          'button',
          {
            className: 'bubble-attach-file',
            type: 'button',
            onClick: async (e) => {
              e.stopPropagation();
              if (!msg.path) return;
              const resolved = url ?? (await createSchoolFileUrl(msg.path));
              if (!resolved || !isSafeMediaUrl(resolved)) return;
              const link = document.createElement('a');
              link.href = resolved;
              link.download = sanitizeDownloadName(msg.fileName, 'fichier');
              if (!resolved.startsWith('data:')) {
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
              }
              document.body.appendChild(link);
              link.click();
              link.remove();
            },
          },
          FileText({ size: 15 }),
          h('span', null, fileLabel(msg)),
        ),
      );
    }

    const immediate = resolveMediaUrl(msg.path, (url) => {
      if (slot.isConnected) draw(url);
    });
    draw(immediate);
    return slot;
  }

  function buildVoiceBubble(msg) {
    const wrap = h('div', { className: 'bubble-voice', onClick: (e) => e.stopPropagation() });
    let audioEl = null;
    let playing = false;
    let currentTime = 0;
    let duration = msg.duration ?? 0;

    function drawVoice(url) {
      const total = duration > 0 ? duration : (msg.duration ?? 0);
      const progress = total > 0 ? Math.min(100, (currentTime / total) * 100) : 0;
      const playBtn = h(
        'button',
        {
          type: 'button',
          className: 'bubble-voice-btn',
          disabled: !url,
          'aria-label': playing ? 'Mettre en pause' : 'Écouter le vocal',
          onClick: () => {
            if (!audioEl || !url) return;
            if (playing) {
              audioEl.pause();
              return;
            }
            void audioEl.play().catch(() => {
              playing = false;
              drawVoice(url);
            });
          },
        },
        playing ? Pause({ size: 15 }) : Play({ size: 15 }),
      );

      const fillEl = h('span', { className: 'bubble-voice-fill', style: { width: `${progress}%` } });
      const timeEl = h('span', { className: 'bubble-voice-time' }, formatDuration(playing || currentTime > 0 ? currentTime : total));
      const rangeInput = h('input', {
        type: 'range',
        min: 0,
        max: 100,
        value: progress,
        disabled: !url || total <= 0,
        'aria-label': 'Position de lecture',
        onInput: (e) => {
          if (!audioEl || total <= 0) return;
          const nextTime = (Number(e.currentTarget.value) / 100) * total;
          audioEl.currentTime = nextTime;
          currentTime = nextTime;
          fillEl.style.width = `${e.currentTarget.value}%`;
          timeEl.textContent = formatDuration(nextTime);
        },
      });

      if (url && !audioEl) {
        audioEl = h('audio', {
          src: url,
          preload: 'metadata',
          onLoadedMetadata: () => {
            const d = audioEl.duration;
            if (Number.isFinite(d) && d > 0) {
              duration = d;
              timeEl.textContent = formatDuration(d);
            }
          },
          onPlay: () => {
            playing = true;
            playBtn.replaceChildren(Pause({ size: 15 }));
          },
          onPause: () => {
            playing = false;
            playBtn.replaceChildren(Play({ size: 15 }));
          },
          onError: () => {
            playing = false;
            playBtn.replaceChildren(Play({ size: 15 }));
          },
          onTimeUpdate: () => {
            currentTime = audioEl.currentTime;
            const t = duration > 0 ? duration : (msg.duration ?? 0);
            const pct = t > 0 ? Math.min(100, (currentTime / t) * 100) : 0;
            fillEl.style.width = `${pct}%`;
            rangeInput.value = String(pct);
            timeEl.textContent = formatDuration(currentTime);
          },
          onEnded: () => {
            playing = false;
            currentTime = 0;
            fillEl.style.width = '0%';
            rangeInput.value = '0';
            timeEl.textContent = formatDuration(duration > 0 ? duration : (msg.duration ?? 0));
            playBtn.replaceChildren(Play({ size: 15 }));
          },
        });
      }

      replaceContent(
        wrap,
        audioEl,
        playBtn,
        h('div', { className: 'bubble-voice-track' }, h('div', { className: 'bubble-voice-bar' }, fillEl, rangeInput), timeEl),
      );
    }

    const immediate = resolveMediaUrl(msg.path, (url) => {
      if (wrap.isConnected) drawVoice(url);
    });
    drawVoice(immediate);
    return wrap;
  }

  function openDeleteDialog(target) {
    let deleteBusy = false;
    openModal({
      title: 'Supprimer ce message ?',
      render: (close) => {
        const body = h('div');
        const sub = h(
          'p',
          { className: 'modal-sub' },
          isImageMessage(target)
            ? 'Choisissez comment supprimer cette photo.'
            : 'Choisissez si vous souhaitez retirer ce message uniquement pour vous ou pour tout le monde.',
        );
        const btnAll = canDeleteForEveryone(target)
          ? h(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger',
                onClick: async () => {
                  if (deleteBusy) return;
                  deleteBusy = true;
                  btnAll.disabled = true;
                  btnAll.textContent = 'Suppression…';
                  deletedIds.add(target.id);
                  messages = messages.filter((item) => item.id !== target.id);
                  saveHistory(profile.id, messages);
                  if (pendingIds.has(target.id)) {
                    close();
                    selectedMessage = null;
                    render();
                    return;
                  }
                  try {
                    await deleteStaffMessage(target.id, target.path);
                    showToast('Message supprimé pour tout le monde');
                  } catch {
                    deletedIds.delete(target.id);
                    if (!messages.some((item) => item.id === target.id)) {
                      messages = [...messages, target].sort((a, b) => a.at - b.at);
                      saveHistory(profile.id, messages);
                    }
                    showToast('Suppression impossible');
                  } finally {
                    selectedMessage = null;
                    close();
                    render();
                  }
                },
              },
              Trash2({ size: 15 }),
              ' Supprimer pour tout le monde',
            )
          : null;

        const btnMe = h(
          'button',
          {
            type: 'button',
            className: 'btn',
            onClick: () => {
              if (!canDeleteMessage(target)) {
                close();
                return;
              }
              if (!hiddenIds.includes(target.id)) {
                hiddenIds = [...hiddenIds, target.id];
                saveHiddenIds(profile.id, hiddenIds);
              }
              selectedMessage = null;
              close();
              showToast('Message supprimé pour vous');
            },
          },
          'Supprimer pour moi',
        );

        const btnCancel = h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler');
        body.append(sub, h('div', { className: 'msg-delete-options' }, btnAll, btnMe, btnCancel));
        return body;
      },
    });
  }

  async function handlePickedFile(file) {
    if (busy) return;
    busy = true;
    composerError = null;
    audioFallback = false;
    render();
    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressChatImageToWebp(file);
        pushMessage({
          id: newId(),
          from: profile.id,
          name: profile.full_name,
          to: active,
          kind: 'file',
          path: compressed.dataUrl,
          mimeType: compressed.mimeType,
          fileName: file.name,
          at: Date.now(),
        });
        return;
      }

      const isAudio = file.type.startsWith('audio/') || /\.(mp3|m4a|wav|aac|opus)$/i.test(file.name);
      if (file.size <= MAX_DIRECT_MEDIA_BYTES) {
        const dataUrl = await blobToDataUrl(file);
        if (dataUrl.length <= MAX_DIRECT_DATA_CHARS) {
          const dur = isAudio ? await readAudioDuration(dataUrl) : undefined;
          pushMessage({
            id: newId(),
            from: profile.id,
            name: profile.full_name,
            to: active,
            kind: isAudio ? 'voice' : 'file',
            path: dataUrl,
            mimeType: file.type || undefined,
            fileName: isAudio ? undefined : file.name,
            duration: dur,
            at: Date.now(),
          });
          return;
        }
      }

      const uploaded = await uploadStaffAttachment(file, profile.id, file.name);
      if (uploaded.error || !uploaded.path) {
        composerError = file.type.startsWith('video/')
          ? 'Vidéo trop volumineuse (550 Ko max en envoi direct).'
          : isAudio
            ? 'Audio trop volumineux (550 Ko max en envoi direct).'
            : 'Fichier trop volumineux (550 Ko max en envoi direct).';
        return;
      }
      pushMessage({
        id: newId(),
        from: profile.id,
        name: profile.full_name,
        to: active,
        kind: isAudio ? 'voice' : 'file',
        path: uploaded.path,
        mimeType: file.type || undefined,
        fileName: isAudio ? undefined : file.name,
        duration: isAudio ? 1 : undefined,
        at: Date.now(),
      });
    } catch (e) {
      composerError = e instanceof Error ? e.message : 'Envoi impossible.';
    } finally {
      busy = false;
      if (alive) render();
    }
  }

  function stopRecording(cancelFlag) {
    cancelled = cancelFlag;
    const rec = recorder;
    recorder = null;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }

  async function startRecording() {
    if (recording || busy) return;
    composerError = null;
    audioFallback = false;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      composerError = 'Enregistrement direct indisponible sur ce navigateur.';
      audioFallback = true;
      render();
      return;
    }
    cancelled = false;
    let micStream;
    try {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (firstErr) {
        if (firstErr instanceof DOMException && firstErr.name === 'OverconstrainedError') {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: {} });
        } else {
          throw firstErr;
        }
      }
    } catch (err) {
      composerError = formatMicError(err);
      audioFallback = true;
      render();
      return;
    }

    stream = micStream;
    try {
      const created = createAudioRecorder(micStream);
      recorder = created.recorder;
      chunks = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const elapsed = (Date.now() - startedAt) / 1000;
        stream?.getTracks().forEach((t) => t.stop());
        stream = null;
        if (recTimer) {
          window.clearInterval(recTimer);
          recTimer = null;
        }
        recording = false;
        seconds = 0;
        if (cancelled) {
          if (alive) render();
          return;
        }
        if (elapsed < 0.4 || chunks.length === 0) {
          composerError = 'Enregistrement trop court.';
          if (alive) render();
          return;
        }
        const finalType = created.recorder.mimeType || created.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: finalType });
        if (blob.size === 0) {
          composerError = 'Audio vide.';
          if (alive) render();
          return;
        }
        busy = true;
        if (alive) render();
        void (async () => {
          try {
            if (blob.size <= MAX_DIRECT_MEDIA_BYTES) {
              const dataUrl = await blobToDataUrl(blob);
              if (dataUrl.length <= MAX_DIRECT_DATA_CHARS) {
                pushMessage({
                  id: newId(),
                  from: profile.id,
                  name: profile.full_name,
                  to: active,
                  kind: 'voice',
                  path: dataUrl,
                  mimeType: finalType,
                  duration: Math.max(1, Math.round(elapsed)),
                  at: Date.now(),
                });
                return;
              }
            }
            const ext = finalType.includes('mp4') ? 'mp4' : finalType.includes('ogg') ? 'ogg' : 'webm';
            const uploaded = await uploadStaffAttachment(blob, profile.id, `vocal-${Date.now()}.${ext}`);
            if (uploaded.error || !uploaded.path) {
              composerError = 'Vocal trop long (60 s max).';
              return;
            }
            pushMessage({
              id: newId(),
              from: profile.id,
              name: profile.full_name,
              to: active,
              kind: 'voice',
              path: uploaded.path,
              mimeType: finalType,
              duration: Math.max(1, Math.round(elapsed)),
              at: Date.now(),
            });
          } catch {
            composerError = 'Vocal non envoyé.';
          } finally {
            busy = false;
            if (alive) render();
          }
        })();
      };

      startedAt = Date.now();
      seconds = 0;
      recording = true;
      render();
      try {
        recorder.start(250);
      } catch {
        recorder.start();
      }
      recTimer = window.setInterval(() => {
        seconds = (Date.now() - startedAt) / 1000;
        const timeEl = root.querySelector('.rec-time');
        if (timeEl) timeEl.textContent = formatDuration(seconds);
        if (seconds >= 60) stopRecording(false);
      }, 250);
    } catch {
      micStream.getTracks().forEach((t) => t.stop());
      stream = null;
      recording = false;
      composerError = 'Enregistrement vocal impossible sur ce navigateur.';
      audioFallback = true;
      render();
    }
  }

  function render() {
    notifyConversation();
    root.className = `msgr${chatOpen ? ' chat-open' : ''}`;

    const colleagues = (people ?? []).filter((item) => item.id !== profile.id);
    const q = staffSearch.trim().toLowerCase();
    const visibleColleagues = q ? colleagues.filter((item) => item.full_name.toLowerCase().includes(q)) : colleagues;
    const vis = visibleMessages();
    const convKey = conversationFor(active);
    const convMessages = vis.filter((msg) => messageInConversation(profile.id, convKey, msg));
    const peopleById = Object.fromEntries((people ?? []).map((p) => [p.id, p]));

    const listEl = h(
      'aside',
      { className: 'msgr-list', 'aria-label': 'Conversations du personnel' },
      h(
        'div',
        { className: 'msgr-search-wrap' },
        h(
          'div',
          { className: 'search-box', style: { maxWidth: 'none' } },
          h('input', {
            type: 'search',
            value: staffSearch,
            placeholder: 'Rechercher un collègue…',
            'aria-label': 'Rechercher un collègue',
            style: { paddingLeft: '12px' },
            onInput: (e) => {
              staffSearch = e.currentTarget.value;
              const container = root.querySelector('.msgr-people');
              if (container) updatePeopleList(container);
            },
          }),
        ),
      ),
    );

    const peopleListEl = h('div', { className: 'msgr-people', role: 'list' });
    function updatePeopleList(targetEl) {
      const cq = staffSearch.trim().toLowerCase();
      const filteredCols = cq ? colleagues.filter((item) => item.full_name.toLowerCase().includes(cq)) : colleagues;
      const items = [
        h(
          'button',
          {
            type: 'button',
            className: `msgr-person${active === GENERAL ? ' on' : ''}`,
            role: 'listitem',
            onClick: () => openConversation(GENERAL),
          },
          h('span', { className: 'avatar', style: { width: '36px', height: '36px' }, 'aria-hidden': 'true' }, MessagesSquare({ size: 16 })),
          h(
            'span',
            { className: 'msgr-person-body' },
            h('strong', null, 'Canal général'),
            h('small', null, previewOf(lastFor(GENERAL, vis)) || 'Personnel'),
          ),
          unread[GENERAL] ? h('span', { className: 'msgr-person-badge' }, String(unread[GENERAL])) : null,
        ),
        ...filteredCols.map((person) => {
          const conv = conversationKey(profile.id, person.id);
          const fallbackRole = person.role === 'admin' ? 'Administration' : person.subject?.trim() || 'Professeur';
          return h(
            'button',
            {
              type: 'button',
              className: `msgr-person${active === person.id ? ' on' : ''}`,
              role: 'listitem',
              onClick: () => openConversation(person.id),
            },
            UserAvatar({ profile: person, size: 36, radius: 8 }),
            h(
              'span',
              { className: 'msgr-person-body' },
              h('strong', null, person.full_name),
              h('small', null, previewOf(lastFor(conv, vis)) || fallbackRole),
            ),
            unread[conv] ? h('span', { className: 'msgr-person-badge' }, String(unread[conv])) : null,
          );
        }),
      ];
      if (people !== null && colleagues.length === 0) {
        items.push(h('div', { className: 'empty' }, Users({ size: 22 }), h('strong', null, 'Aucun collègue')));
      }
      replaceContent(targetEl, ...items);
    }
    updatePeopleList(peopleListEl);
    listEl.appendChild(peopleListEl);

    // Build message stream
    const streamRows = [];
    let lastDay = '';
    convMessages.forEach((msg, index) => {
      const day = formatDayLabel(msg.at);
      if (day !== lastDay) {
        lastDay = day;
        streamRows.push(h('div', { className: 'msgr-day' }, day));
      }
      const previous = convMessages[index - 1];
      const grouped = previous !== undefined && previous.from === msg.from && msg.at - previous.at < 5 * 60_000;
      const senderProfile = peopleById[msg.from] ?? { id: msg.from, full_name: msg.name, role: 'teacher', avatar: null };
      const mine = msg.from === profile.id;
      const showSender = !mine && !grouped;
      const selected = selectedMessage?.id === msg.id;
      const mediaOnly = msg.kind === 'file' && (isImageMessage(msg) || isVideoMessage(msg));
      const isGroupStart = !grouped;

      let pressTimer = null;
      let longPressed = false;
      const cancelPress = () => {
        if (pressTimer) {
          window.clearTimeout(pressTimer);
          pressTimer = null;
        }
      };

      const bodyNode = h(
        'div',
        { className: `bubble-body${mediaOnly ? ' bubble-body-media' : ''}${isGroupStart && !mediaOnly ? ' bubble-body-tail' : ''}` },
        showSender ? h('span', { className: `bubble-sender${mediaOnly ? ' bubble-sender-media' : ''}` }, msg.name) : null,
        msg.kind === 'text' ? h('span', null, msg.text ?? '') : null,
        msg.kind === 'file' ? buildFileBubble(msg) : null,
        msg.kind === 'voice' ? buildVoiceBubble(msg) : null,
      );

      streamRows.push(
        h(
          'div',
          {
            className: `bubble-row${mine ? ' bubble-row-me' : ' bubble-row-other'}${selected ? ' bubble-row-selected' : ''}${grouped ? ' bubble-row-grouped' : ''}`,
            onContextMenu: (e) => {
              e.preventDefault();
              selectedMessage = selectedMessage?.id === msg.id ? null : msg;
              render();
            },
            onTouchStart: () => {
              longPressed = false;
              cancelPress();
              pressTimer = window.setTimeout(() => {
                longPressed = true;
                selectedMessage = selectedMessage?.id === msg.id ? null : msg;
                render();
              }, 450);
            },
            onTouchEnd: cancelPress,
            onTouchMove: cancelPress,
            onTouchCancel: cancelPress,
            onClick: () => {
              if (longPressed) {
                longPressed = false;
                return;
              }
              if (msg.kind === 'text' || selected) {
                selectedMessage = selectedMessage?.id === msg.id ? null : msg;
                render();
              }
            },
          },
          !mine
            ? showSender
              ? h('div', { className: 'bubble-avatar' }, UserAvatar({ profile: senderProfile, size: 28, radius: 7 }))
              : h('span', { className: 'bubble-avatar-spacer', 'aria-hidden': 'true' })
            : null,
          h('div', { className: 'bubble' }, bodyNode, h('span', { className: 'bubble-meta' }, h('span', null, formatClock(msg.at)))),
        ),
      );
    });

    const scrollEl = h(
      'div',
      { className: 'msgr-scroll' },
      convMessages.length === 0 ? h('div', { className: 'empty' }, Send({ size: 20 }), h('strong', null, 'Aucun message')) : null,
      ...streamRows,
    );

    const fileInput = h('input', {
      type: 'file',
      accept: ACCEPTED,
      hidden: true,
      tabIndex: -1,
      'aria-hidden': 'true',
      onChange: (e) => {
        const file = e.currentTarget.files?.[0] ?? null;
        e.currentTarget.value = '';
        if (file) void handlePickedFile(file);
      },
    });
    const audioInput = h('input', {
      type: 'file',
      accept: 'audio/*',
      capture: 'user',
      hidden: true,
      tabIndex: -1,
      'aria-hidden': 'true',
      onChange: (e) => {
        const file = e.currentTarget.files?.[0] ?? null;
        e.currentTarget.value = '';
        if (file) void handlePickedFile(file);
      },
    });

    const textareaEl = h('textarea', {
      rows: 1,
      maxLength: 4000,
      value: textDraft,
      placeholder: 'Message…',
      'aria-label': 'Votre message',
      onInput: (e) => {
        textDraft = e.currentTarget.value;
        e.currentTarget.style.height = 'auto';
        e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 110)}px`;
        updateSendToggle();
      },
      onKeyDown: (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendTextMessage();
        }
      },
    });

    function sendTextMessage() {
      const value = textDraft.trim();
      if (!value) return;
      composerError = null;
      audioFallback = false;
      pushMessage({
        id: newId(),
        from: profile.id,
        name: profile.full_name,
        to: active,
        kind: 'text',
        text: value,
        at: Date.now(),
      });
      textDraft = '';
      render();
    }

    const actionsWrap = h('span', { style: { display: 'contents' } });
    function updateSendToggle() {
      if (recording) {
        replaceContent(
          actionsWrap,
          h('button', { className: 'icon-btn', type: 'button', 'aria-label': 'Annuler le vocal', onClick: () => stopRecording(true) }, X({ size: 19 })),
          h('button', { className: 'msgr-mic', type: 'button', 'aria-label': 'Envoyer le vocal', onClick: () => stopRecording(false) }, Send({ size: 17 })),
        );
      } else if (textDraft.trim().length > 0) {
        replaceContent(
          actionsWrap,
          h('button', { className: 'msgr-send', type: 'button', disabled: busy, 'aria-label': 'Envoyer', onClick: sendTextMessage }, Send({ size: 17 })),
        );
      } else {
        replaceContent(
          actionsWrap,
          h('button', {
            className: 'icon-btn',
            type: 'button',
            disabled: busy,
            'aria-label': 'Joindre une photo, vidéo, audio ou document',
            onClick: () => fileInput.click(),
          }, Paperclip({ size: 19 })),
          h('button', {
            className: 'msgr-mic',
            type: 'button',
            disabled: busy,
            'aria-label': 'Message vocal',
            onClick: () => void startRecording(),
          }, Mic({ size: 18 })),
        );
      }
    }
    updateSendToggle();

    const chatSection = h(
      'section',
      { className: `msgr-chat${chatOpen ? ' open' : ''}`, 'aria-label': 'Conversation' },
      selectedMessage
        ? h(
            'div',
            { className: 'msg-action-bar', role: 'toolbar', 'aria-label': 'Actions du message' },
            h(
              'span',
              { className: 'msg-action-label' },
              selectedMessage.kind === 'text'
                ? 'Message sélectionné'
                : isImageMessage(selectedMessage)
                  ? 'Photo sélectionnée'
                  : 'Pièce jointe sélectionnée',
            ),
            h(
              'div',
              { className: 'msg-action-buttons' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'btn btn-small',
                  onClick: async () => {
                    const msg = selectedMessage;
                    if (!msg) return;
                    const content = msg.kind === 'text'
                      ? (msg.text ?? '')
                      : msg.fileName || (isImageMessage(msg) ? 'Photo' : isVideoMessage(msg) ? 'Vidéo' : 'Message vocal');
                    selectedMessage = null;
                    if (!content) {
                      render();
                      return;
                    }
                    try {
                      await navigator.clipboard.writeText(content);
                      showToast('Message copié');
                    } catch {
                      showToast('Copie impossible');
                    }
                  },
                },
                Copy({ size: 14 }),
                ' Copier',
              ),
              canDeleteMessage(selectedMessage)
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'btn btn-danger btn-small',
                      onClick: () => {
                        const target = selectedMessage;
                        selectedMessage = null;
                        render();
                        if (target) openDeleteDialog(target);
                      },
                    },
                    Trash2({ size: 14 }),
                    ' Supprimer',
                  )
                : null,
              h(
                'button',
                {
                  type: 'button',
                  className: 'icon-btn',
                  'aria-label': 'Annuler la sélection',
                  onClick: () => {
                    selectedMessage = null;
                    render();
                  },
                },
                X({ size: 16 }),
              ),
            ),
          )
        : null,
      scrollEl,
      sendError
        ? h(
            'div',
            { className: 'msgr-typing', role: 'alert' },
            h('span', null, sendError),
            h('button', { type: 'button', className: 'msgr-typing-action', onClick: () => { sendError = null; render(); } }, 'Fermer'),
          )
        : null,
      composerError
        ? h(
            'div',
            { className: 'msgr-typing', role: 'alert' },
            h('span', null, composerError),
            audioFallback
              ? h('button', { type: 'button', className: 'msgr-typing-action', onClick: () => audioInput.click() }, 'Importer un audio')
              : null,
          )
        : null,
      h(
        'div',
        { className: 'msgr-inputbar' },
        recording
          ? h('div', { className: 'msgr-recording', 'aria-live': 'polite' }, h('span', { className: 'rec-dot', 'aria-hidden': 'true' }), h('span', { className: 'rec-time' }, formatDuration(seconds)))
          : h('div', { className: 'msgr-text' }, textareaEl),
        fileInput,
        audioInput,
        actionsWrap,
      ),
    );

    const lightbox = previewImage && isSafeMediaUrl(previewImage.src)
      ? h(
          'div',
          {
            className: 'media-lightbox',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': previewImage.name,
            onClick: () => {
              previewImage = null;
              render();
            },
          },
          h(
            'div',
            { className: 'media-lightbox-bar', onClick: (e) => e.stopPropagation() },
            h('span', null, previewImage.name),
            h(
              'div',
              { className: 'table-actions' },
              h(
                'a',
                {
                  className: 'icon-btn media-lightbox-btn',
                  href: previewImage.src,
                  download: sanitizeDownloadName(previewImage.name, 'image'),
                  'aria-label': 'Télécharger',
                },
                Download({ size: 18 }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'icon-btn media-lightbox-btn',
                  'aria-label': 'Fermer',
                  onClick: () => {
                    previewImage = null;
                    render();
                  },
                },
                X({ size: 20 }),
              ),
            ),
          ),
          h('img', { src: previewImage.src, alt: previewImage.name, className: 'media-lightbox-img', onClick: (e) => e.stopPropagation() }),
        )
      : null;

    replaceContent(
      root,
      listEl,
      chatSection,
      lightbox,
      toast ? h('div', { className: 'msg-toast', role: 'status', 'aria-live': 'polite' }, toast) : null,
    );

    requestAnimationFrame(() => {
      scrollEl.scrollTop = scrollEl.scrollHeight;
    });
  }

  function openConversation(personId) {
    active = personId;
    chatOpen = true;
    selectedMessage = null;
    const conv = conversationFor(personId);
    if (unread[conv]) {
      const next = { ...unread };
      delete next[conv];
      unread = next;
      saveUnread(profile.id, unread);
    }
    render();
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (previewImage) {
        previewImage = null;
        render();
      } else if (selectedMessage) {
        selectedMessage = null;
        render();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  void (async () => {
    try {
      people = await fetchStaff();
    } catch {
      people = [];
    }
    if (!alive) return;
    render();

    unsubSnapshot = onSnapshot(
      staffMessagesQuery(),
      (snapshot) => {
        const incomingRows = snapshot.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              from: String(data.from ?? ''),
              name: String(data.name ?? ''),
              to: String(data.to ?? GENERAL),
              kind: data.kind ?? 'text',
              text: typeof data.text === 'string' ? data.text : undefined,
              path: typeof data.path === 'string' ? data.path : undefined,
              mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
              fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
              duration: typeof data.duration === 'number' ? data.duration : undefined,
              at: Number(data.at ?? Date.now()),
            };
          })
          .reverse();

        const incomingIds = new Set(incomingRows.map((row) => row.id));
        const oldestIncomingAt = incomingRows.length >= 150 ? (incomingRows[0]?.at ?? 0) : 0;

        const byId = new Map();
        for (const existing of messages) {
          if (deletedIds.has(existing.id)) continue;
          const keepPending = pendingIds.has(existing.id);
          const keepOlderWindow = oldestIncomingAt > 0 && existing.at < oldestIncomingAt;
          if (incomingIds.has(existing.id) || keepPending || keepOlderWindow) {
            byId.set(existing.id, existing);
          }
        }
        for (const item of incomingRows) {
          if (deletedIds.has(item.id)) continue;
          const existed = byId.has(item.id);
          byId.set(item.id, item);
          if (!existed) {
            const conv = item.from === profile.id ? conversationKey(profile.id, item.to) : conversationKey(profile.id, item.from);
            if (active !== conv && item.from !== profile.id) {
              unread = { ...unread, [conv]: (unread[conv] ?? 0) + 1 };
              saveUnread(profile.id, unread);
            }
          }
        }
        messages = [...byId.values()].sort((a, b) => a.at - b.at);
        saveHistory(profile.id, messages);
        if (alive) render();
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staff_messages');
      },
    );
  })();

  render();

  return {
    el: root,
    reset() {
      chatOpen = false;
      selectedMessage = null;
      previewImage = null;
      render();
    },
    cleanup() {
      alive = false;
      window.removeEventListener('keydown', onKeyDown);
      if (toastTimer) window.clearTimeout(toastTimer);
      if (recTimer) window.clearInterval(recTimer);
      cancelled = true;
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* ignore */ }
      }
      stream?.getTracks().forEach((t) => t.stop());
      unsubSnapshot?.();
    },
  };
}
