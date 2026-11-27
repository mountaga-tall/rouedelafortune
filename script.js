// Logo central : conserve le PNG si disponible, sinon affiche le logo vectoriel.
const hubLogoImg = document.getElementById("hubLogoImg");
const hubLogoSvg = document.getElementById("hubLogoSvg");

function updateHubLogo() {
    const imageLoaded = hubLogoImg.complete && hubLogoImg.naturalWidth > 0;
    hubLogoImg.classList.toggle("hidden", !imageLoaded);
    hubLogoSvg.classList.toggle("hidden", imageLoaded);
}

hubLogoImg.addEventListener("load", updateHubLogo);
hubLogoImg.addEventListener("error", updateHubLogo);
updateHubLogo();


        /**
         * RÉPARTITION ÉQUILIBRÉE DES 32 SECTEURS
         * 8 cadeaux et exactement 3 cases "Pas de chance" entre chaque cadeau.
         */
        const WINNING_PRIZES = [
            { label: "Un plat de frites", wheelLabel: "Plat de frites", isWin: true, icon: "🍟", bg: "#d97706", text: "#ffffff" },
            { label: "Une petite bouteille d'eau", wheelLabel: "Bouteille d'eau", isWin: true, icon: "💧", bg: "#0284c7", text: "#ffffff" },
            { label: "Un chawarma", wheelLabel: "Chawarma", isWin: true, icon: "🌯", bg: "#7c3aed", text: "#ffffff" },
            { label: "Une boule de glace", wheelLabel: "Boule de glace", isWin: true, icon: "🍨", bg: "#db2777", text: "#ffffff" },
            { label: "Une pizza moyenne", wheelLabel: "Pizza moyenne", isWin: true, icon: "🍕", bg: "#b91c1c", text: "#ffffff" },
            { label: "Un demi poulet au choix", wheelLabel: "Demi poulet au choix", isWin: true, icon: "🍗", bg: "#C81D11", text: "#ffffff" },
            { label: "Une canette non alcoolisée", wheelLabel: "Canette sans alcool", isWin: true, icon: "🥤", bg: "#059669", text: "#ffffff" },
            { label: "Un Fresco", wheelLabel: "Fresco", isWin: true, icon: "🧃", bg: "#0ea5e9", text: "#ffffff" }
        ];

        const LOSE_STYLES = [
            { label: "Pas de chance", isWin: false, icon: "🍀", bg: "#1c1917", text: "#e7e5e4" },
            { label: "Pas de chance", isWin: false, icon: "🎲", bg: "#292524", text: "#d6d3d1" }
        ];

        function shuffleArray(array) {
            const copy = [...array];
            for (let i = copy.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [copy[i], copy[j]] = [copy[j], copy[i]];
            }
            return copy;
        }

        function buildBalancedRandomSegments() {
            const orderedPrizes = shuffleArray(WINNING_PRIZES.map(prize => ({ ...prize })));
            // Alterne dé et trèfle sur toutes les cases perdantes, sans répétition consécutive.
            const firstLosingStyle = Math.floor(Math.random() * LOSE_STYLES.length);
            const losingSectors = Array.from({ length: 24 }, (_, index) => ({
                ...LOSE_STYLES[(firstLosingStyle + index) % LOSE_STYLES.length]
            }));

            // 3 cases « Pas de chance » sont placées après chacun des 8 cadeaux.
            const segments = [];
            let losingIndex = 0;
            orderedPrizes.forEach(prize => {
                segments.push(prize);
                segments.push(
                    losingSectors[losingIndex++],
                    losingSectors[losingIndex++],
                    losingSectors[losingIndex++]
                );
            });

            return segments;
        }

        let SEGMENTS = buildBalancedRandomSegments();
        let NUM_SEGMENTS = SEGMENTS.length;
        let ARC_ANGLE = (2 * Math.PI) / NUM_SEGMENTS;

        // Références DOM
        const wheelContainer = document.getElementById('wheelContainer');
        const canvas = document.getElementById('wheelCanvas');
        const ctx = canvas.getContext('2d');
        const wheelPointer = document.getElementById('wheelPointer');
        const spinCenterBtn = document.getElementById('spinCenterBtn');
        const spinMainBtn = document.getElementById('spinMainBtn');
        const soundToggleBtn = document.getElementById('soundToggleBtn');
        const soundIcon = document.getElementById('soundIcon');
        const soundText = document.getElementById('soundText');

        // Modale
        const resultModal = document.getElementById('resultModal');
        const modalBannerGlow = document.getElementById('modalBannerGlow');
        const modalEmoji = document.getElementById('modalEmoji');
        const modalTitle = document.getElementById('modalTitle');
        const modalPrizeBox = document.getElementById('modalPrizeBox');
        const modalPrizeName = document.getElementById('modalPrizeName');
        const modalMessage = document.getElementById('modalMessage');
        const validationTicket = document.getElementById('validationTicket');
        const ticketCode = document.getElementById('ticketCode');
        const ticketTime = document.getElementById('ticketTime');
        const closeModalBtn = document.getElementById('closeModalBtn');

        // Historique
        const staffDrawerBtn = document.getElementById('staffDrawerBtn');
        const staffDrawerOverlay = document.getElementById('staffDrawerOverlay');
        const closeDrawerBtn = document.getElementById('closeDrawerBtn');
        const historyBadge = document.getElementById('historyBadge');
        const historyList = document.getElementById('historyList');
        const statTotalSpins = document.getElementById('statTotalSpins');
        const statTotalWins = document.getElementById('statTotalWins');
        const resetHistoryBtn = document.getElementById('resetHistoryBtn');
        const resetBtnLabel = document.getElementById('resetBtnLabel');

        // État
        let currentRotation = 0;
        let isSpinning = false;
        let soundEnabled = true;
        let audioCtx = null;
        let pointerBounceAnimation = null;
        let lastSegmentIndex = -1;
        let lastTickAt = 0;
        let lastPointerBounceAt = 0;
        let spinHistory = [];
        let resetConfirmTimeout = null;
        let resetArmed = false;
        let playerRegistered = false;
        let activeSpinChallenge = null;

        function normalizeSpinHistory(value) {
            if (!Array.isArray(value)) return [];
            return value.slice(0, 100)
                .filter(item => item && typeof item === 'object' && !Array.isArray(item))
                .map(item => ({
                    label: typeof item.label === 'string' ? item.label.slice(0, 120) : '',
                    icon: typeof item.icon === 'string' ? item.icon.slice(0, 12) : '',
                    isWin: item.isWin === true,
                    time: typeof item.time === 'string' ? item.time.slice(0, 40) : '',
                    code: typeof item.code === 'string' ? item.code.slice(0, 24) : ''
                }))
                .filter(item => item.label.length > 0)
                .slice(0, 50);
        }

        function escapeHistoryHtml(value) {
            return String(value ?? '').replace(/[&<>"']/g, character => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[character]);
        }

        try {
            const saved = localStorage.getItem('el_patron_wheel_history');
            if (saved) {
                spinHistory = normalizeSpinHistory(JSON.parse(saved));
            }
        } catch (e) {
            spinHistory = [];
        }

        /**
         * MOTEUR AUDIO SYNTHÉTISÉ (WEB AUDIO API)
         */
        function initAudio() {
            if (!audioCtx) {
                const AudioContextClass = window.AudioContext || window.webkitAudioContext;
                if (AudioContextClass) {
                    audioCtx = new AudioContextClass();
                }
            }
            if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
        }

        function playTickSound() {
            if (!soundEnabled || !audioCtx) return;
            try {
                const now = audioCtx.currentTime;
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(640, now);
                osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

                gain.gain.setValueAtTime(0.18, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

                osc.connect(gain);
                gain.connect(audioCtx.destination);

                osc.start(now);
                osc.stop(now + 0.05);
            } catch (e) {}
        }

        function playWinSound() {
            if (!soundEnabled || !audioCtx) return;
            try {
                const now = audioCtx.currentTime;
                const notes = [523.25, 659.25, 783.99, 1046.50];
                notes.forEach((freq, idx) => {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();

                    osc.type = 'sine';
                    const startTime = now + idx * 0.11;
                    osc.frequency.setValueAtTime(freq, startTime);

                    gain.gain.setValueAtTime(0.001, startTime);
                    gain.gain.linearRampToValueAtTime(0.25, startTime + 0.03);
                    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);

                    osc.connect(gain);
                    gain.connect(audioCtx.destination);

                    osc.start(startTime);
                    osc.stop(startTime + 0.48);
                });
            } catch (e) {}
        }

        function playLoseSound() {
            if (!soundEnabled || !audioCtx) return;
            try {
                const now = audioCtx.currentTime;
                const notes = [392.00, 329.63];
                notes.forEach((freq, idx) => {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();

                    osc.type = 'sine';
                    const startTime = now + idx * 0.18;
                    osc.frequency.setValueAtTime(freq, startTime);

                    gain.gain.setValueAtTime(0.001, startTime);
                    gain.gain.linearRampToValueAtTime(0.16, startTime + 0.04);
                    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

                    osc.connect(gain);
                    gain.connect(audioCtx.destination);

                    osc.start(startTime);
                    osc.stop(startTime + 0.38);
                });
            } catch (e) {}
        }

        /**
         * RENDU HD OPTIMISÉ
         * La roue est dessinée une seule fois à haute résolution. Pendant le tirage,
         * seul le canvas est tourné par le GPU : aucun redessin lourd à chaque image.
         */
        const MAX_WHEEL_DPR = 2.5;

        function resizeAndDrawWheel() {
            const container = canvas.parentElement;
            if (!container) return;

            const rect = container.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;

            // Résolution Retina nette sans créer un canvas démesuré sur les téléphones.
            const dpr = Math.min(window.devicePixelRatio || 1, MAX_WHEEL_DPR);
            const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
            const pixelHeight = Math.max(1, Math.round(rect.height * dpr));

            if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
                canvas.width = pixelWidth;
                canvas.height = pixelHeight;
            }

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";

            // Dessin statique à zéro degré : les secteurs ne sont pas recalculés pendant le spin.
            drawWheel(rect.width, rect.height);
            canvas.style.transform = `rotate(${currentRotation}rad)`;
        }

        function drawWheel(width, height) {
            if (width <= 0 || height <= 0) return;

            const centerX = width / 2;
            const centerY = height / 2;
            const radius = Math.max(10, Math.min(centerX, centerY) - 4);
            const fontSize = Math.max(9.5, Math.min(14, width * 0.028));

            ctx.clearRect(0, 0, width, height);

            for (let i = 0; i < NUM_SEGMENTS; i++) {
                const seg = SEGMENTS[i];
                const startAngle = i * ARC_ANGLE - Math.PI / 2;
                const endAngle = startAngle + ARC_ANGLE;

                ctx.beginPath();
                ctx.moveTo(centerX, centerY);
                ctx.arc(centerX, centerY, radius, startAngle, endAngle);
                ctx.closePath();

                ctx.fillStyle = seg.bg;
                ctx.fill();

                ctx.lineWidth = 2;
                ctx.strokeStyle = seg.isWin ? "#fde047" : "rgba(255, 255, 255, 0.22)";
                ctx.stroke();

                // Libellé et icône de chaque secteur, peints une seule fois.
                ctx.save();
                ctx.translate(centerX, centerY);
                ctx.rotate(startAngle + ARC_ANGLE / 2);

                ctx.textAlign = "right";
                ctx.textBaseline = "middle";
                ctx.fillStyle = seg.text;
                ctx.font = `${seg.isWin ? "800" : "600"} ${fontSize}px Outfit, sans-serif`;
                ctx.shadowColor = "rgba(0,0,0,0.7)";
                ctx.shadowBlur = 3;

                const textRadius = Math.max(12, radius - 14);
                const wheelLabel = seg.wheelLabel || seg.label;
                ctx.fillText(`${wheelLabel} ${seg.icon}`, textRadius, 0, Math.max(48, radius * 0.68));

                ctx.restore();
            }

            // Clous dorés sur le pourtour, eux aussi dessinés une seule fois.
            for (let i = 0; i < NUM_SEGMENTS; i++) {
                const pinAngle = i * ARC_ANGLE - Math.PI / 2;
                const pinRadius = Math.max(6, radius - 7);
                const pinX = centerX + Math.cos(pinAngle) * pinRadius;
                const pinY = centerY + Math.sin(pinAngle) * pinRadius;

                ctx.beginPath();
                ctx.arc(pinX, pinY, 3.5, 0, Math.PI * 2);
                ctx.fillStyle = "#fef08a";
                ctx.fill();
                ctx.lineWidth = 1;
                ctx.strokeStyle = "#78350f";
                ctx.stroke();
            }
        }

        function getCurrentSegmentIndex(rotationRad) {
            const normalized = ((rotationRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
            const index = Math.floor(((2 * Math.PI - normalized) % (2 * Math.PI)) / ARC_ANGLE);
            return index % NUM_SEGMENTS;
        }

        /**
         * ANIMATION PHYSIQUE DU TIRAGE
         */
        async function spinWheel() {
            if (isSpinning) return;
            if (!playerRegistered) {
                document.getElementById("registrationGate")?.classList.remove("is-hidden");
                return;
            }

            initAudio();
            isSpinning = true;
            wheelContainer.classList.add('is-spinning');
            spinMainBtn.disabled = true;
            spinMainBtn.classList.add('opacity-60', 'cursor-not-allowed');
            spinCenterBtn.disabled = true;
            spinCenterBtn.classList.remove('hub-pulse');

            try {
                const response = await fetch('/api/spins', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ action: 'start' })
                });
                const challenge = await response.json();
                if (!response.ok) {
                    const error = new Error(challenge.error || 'Impossible de lancer le tirage.');
                    error.status = response.status;
                    throw error;
                }

                if (
                    !Array.isArray(challenge.segments) ||
                    challenge.segments.length < 2 ||
                    !Number.isInteger(challenge.targetIndex) ||
                    challenge.targetIndex < 0 ||
                    challenge.targetIndex >= challenge.segments.length
                ) {
                    throw new Error("Le serveur a renvoyé un numéro de case invalide. Relancez le tirage.");
                }

                activeSpinChallenge = challenge;
                SEGMENTS = challenge.segments;
                NUM_SEGMENTS = SEGMENTS.length;
                ARC_ANGLE = (2 * Math.PI) / NUM_SEGMENTS;
                resizeAndDrawWheel();

                const startRotation = currentRotation;
                // Ajouter uniquement des tours entiers préserve exactement la case choisie par le serveur.
                const extraSpins = (5 + Math.floor(Math.random() * 3)) * 2 * Math.PI;
                const desiredRotation = ((2 * Math.PI - (challenge.targetIndex + 0.5) * ARC_ANGLE) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
                const currentNormalized = ((startRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
                const alignmentOffset = (desiredRotation - currentNormalized + 2 * Math.PI) % (2 * Math.PI);
                const targetRotation = startRotation + extraSpins + alignmentOffset;

                // Le serveur exige 4,5 s minimum avant de valider le tirage.
                const duration = 5200 + Math.random() * 600;
                const startTime = performance.now();

                // Décélération progressive : évite l'impression que la roue se bloque en fin de course.
                function easeOutCubic(t) {
                    return 1 - Math.pow(1 - t, 3);
                }

                function animate(now) {
                    const elapsed = now - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    const easedProgress = easeOutCubic(progress);
                    currentRotation = startRotation + (targetRotation - startRotation) * easedProgress;

                    const activeIdx = getCurrentSegmentIndex(currentRotation);
                    if (activeIdx !== lastSegmentIndex) {
                        lastSegmentIndex = activeIdx;

                        // Cadence audio et animation du pointeur limitée pour éviter les à-coups.
                        if (now - lastTickAt >= 34) {
                            lastTickAt = now;
                            playTickSound();
                        }
                        if (now - lastPointerBounceAt >= 78) {
                            lastPointerBounceAt = now;
                            triggerPointerBounce();
                        }
                    }

                    canvas.style.transform = `rotate(${currentRotation}rad)`;

                    if (progress < 1) {
                        requestAnimationFrame(animate);
                    } else {
                        // Fixe exactement l'angle final sans redessiner la roue.
                        currentRotation = targetRotation;
                        canvas.style.transform = `rotate(${currentRotation}rad)`;

                        const visibleIndex = getCurrentSegmentIndex(currentRotation);
                        if (visibleIndex !== challenge.targetIndex) {
                            isSpinning = false;
                            activeSpinChallenge = null;
                            wheelContainer.classList.remove('is-spinning');
                            spinMainBtn.disabled = false;
                            spinMainBtn.classList.remove('opacity-60', 'cursor-not-allowed');
                            spinCenterBtn.disabled = false;
                            spinCenterBtn.classList.add('hub-pulse');
                            const status = document.getElementById('gameStatus');
                            if (status) status.textContent = "";

                            modalBannerGlow.className = "absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-amber-500/20 blur-3xl pointer-events-none";
                            modalEmoji.textContent = "⚠️";
                            modalEmoji.className = "w-20 h-20 mx-auto rounded-3xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-5xl mb-4 shadow-inner";
                            modalTitle.textContent = "TIRAGE NON VALIDÉ";
                            modalTitle.className = "font-patron text-3xl sm:text-4xl font-bold text-amber-200 uppercase tracking-wide mb-2";
                            modalPrizeBox.className = "my-4 py-3.5 px-4 rounded-2xl bg-white/5 border border-amber-400/30";
                            modalPrizeName.textContent = "Veuillez réessayer";
                            modalMessage.textContent = "Ce tour n'a pas été validé. Aucun cadeau n'a été enregistré.";
                            validationTicket.classList.add('hidden');
                            openResultModal();
                            return;
                        }

                        finishSpin(visibleIndex);
                    }
                }

                requestAnimationFrame(animate);
            } catch (error) {
                isSpinning = false;
                activeSpinChallenge = null;
                wheelContainer.classList.remove('is-spinning');
                spinMainBtn.disabled = false;
                spinMainBtn.classList.remove('opacity-60', 'cursor-not-allowed');
                spinCenterBtn.disabled = false;
                spinCenterBtn.classList.add('hub-pulse');
                const status = document.getElementById('gameStatus');
                if (status) status.textContent = error.message || "Le jeu est momentanément indisponible.";
                if (error.status === 401 || error.status === 403) {
                    playerRegistered = false;
                    await initializePlayerAccess();
                }
            }
        }

        function triggerPointerBounce() {
            // Web Animations évite de forcer un recalcul du layout à chaque secteur.
            if (typeof wheelPointer.animate === "function") {
                if (pointerBounceAnimation) pointerBounceAnimation.cancel();

                pointerBounceAnimation = wheelPointer.animate(
                    [
                        { transform: "translateX(-50%) rotate(0deg)" },
                        { transform: "translateX(-50%) rotate(-24deg)", offset: 0.4 },
                        { transform: "translateX(-50%) rotate(0deg)" }
                    ],
                    {
                        duration: 120,
                        easing: "cubic-bezier(0.22, 1, 0.36, 1)"
                    }
                );

                pointerBounceAnimation.onfinish = () => {
                    pointerBounceAnimation = null;
                };
                return;
            }

            // Repli pour les anciens navigateurs, sans lecture synchrone de offsetWidth.
            wheelPointer.classList.remove("pointer-animate");
            requestAnimationFrame(() => wheelPointer.classList.add("pointer-animate"));
        }

        /**
         * AFFICHAGE DU RÉSULTAT & ENREGISTREMENT
         */
        async function finishSpin(winningIndex) {
            const segment = SEGMENTS[winningIndex];
            let persisted = false;
            let validationId = null;
            const now = new Date();
            let timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

            // Le résultat est aussi enregistré sur le serveur avec le profil du participant.
            try {
                const response = await fetch('/api/spins', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ action: 'finish', challengeId: activeSpinChallenge?.challengeId })
                });
                const payload = await response.json();
                if (!response.ok) throw new Error(payload.error || 'Enregistrement impossible.');
                if (
                    Number(payload.targetIndex) !== winningIndex ||
                    payload.label !== segment.label ||
                    Boolean(payload.isWin) !== Boolean(segment.isWin)
                ) {
                    throw new Error("Le résultat enregistré ne correspond pas à la case sous l'aiguille.");
                }
                persisted = true;
                segment.label = payload.label;
                segment.icon = payload.icon;
                segment.isWin = payload.isWin;
                validationId = payload.validationCode || null;
                if (payload.playedAt) {
                    timeStr = new Date(payload.playedAt).toLocaleTimeString('fr-FR', {
                        hour: '2-digit', minute: '2-digit', second: '2-digit'
                    });
                }
            } catch (error) {
                console.error('Historique serveur indisponible:', error);
            }

            isSpinning = false;
            activeSpinChallenge = null;
            wheelContainer.classList.remove('is-spinning');
            spinMainBtn.disabled = false;
            spinMainBtn.classList.remove('opacity-60', 'cursor-not-allowed');
            spinCenterBtn.disabled = false;
            spinCenterBtn.classList.add('hub-pulse');

            if (persisted) {
                recordHistory({
                    label: segment.label,
                    icon: segment.icon,
                    isWin: segment.isWin,
                    time: timeStr,
                    code: validationId
                });
            }

            if (!persisted) {
                playLoseSound();
                modalBannerGlow.className = "absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-amber-500/20 blur-3xl pointer-events-none";
                modalEmoji.textContent = "⚠️";
                modalEmoji.className = "w-20 h-20 mx-auto rounded-3xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-5xl mb-4 shadow-inner";
                modalTitle.textContent = "Tirage non validé";
                modalTitle.className = "font-patron text-3xl sm:text-4xl font-bold text-amber-200 uppercase tracking-wide mb-2";
                modalPrizeBox.className = "my-4 py-3.5 px-4 rounded-2xl bg-white/5 border border-amber-400/30";
                modalPrizeName.textContent = "Résultat à vérifier";
                modalMessage.textContent = "Le serveur n'a pas pu confirmer ce tirage. Aucun cadeau ne peut être remis sur la base de cet écran. Prévenez l'équipe EL PATRÓN.";
                validationTicket.classList.add('hidden');
            } else if (segment.isWin) {
                playWinSound();
                launchConfetti();

                modalBannerGlow.className = "absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-emerald-500/30 blur-3xl pointer-events-none";
                modalEmoji.textContent = segment.icon;
                modalEmoji.className = "w-20 h-20 mx-auto rounded-3xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-5xl mb-4 shadow-inner";
                modalTitle.textContent = persisted ? "GAGNÉ ! 🎉" : "GAIN À CONFIRMER";
                modalTitle.className = "font-patron text-3xl sm:text-4xl font-bold text-emerald-300 uppercase tracking-wide mb-2";

                modalPrizeBox.className = "my-4 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-amber-500/25 to-emerald-500/20 border border-emerald-400/50";
                modalPrizeName.textContent = segment.label;
                if (persisted && validationId) {
                    modalMessage.textContent = "Quel régal ! Présentez votre code à l'équipe EL PATRÓN pour valider votre cadeau.";
                    ticketCode.textContent = validationId;
                    ticketTime.textContent = timeStr;
                    validationTicket.classList.remove('hidden');
                } else {
                    modalMessage.textContent = "Votre gain doit être confirmé par l'équipe EL PATRÓN. La connexion n'a pas permis d'enregistrer le tirage : montrez cet écran au personnel.";
                    validationTicket.classList.add('hidden');
                }
            } else {
                playLoseSound();

                modalBannerGlow.className = "absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-[#C81D11]/25 blur-3xl pointer-events-none";
                modalEmoji.textContent = "😊";
                modalEmoji.className = "w-20 h-20 mx-auto rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center text-5xl mb-4 shadow-inner";
                modalTitle.textContent = "PERDU !";
                modalTitle.className = "font-patron text-3xl sm:text-4xl font-bold text-amber-200 uppercase tracking-wide mb-2";

                modalPrizeBox.className = "my-4 py-3.5 px-4 rounded-2xl bg-white/5 border border-white/15";
                modalPrizeName.textContent = "Pas de chance cette fois";
                modalMessage.textContent = persisted
                    ? "Toute l'équipe EL PATRÓN vous souhaite un excellent appétit et vous invite à retenter votre chance lors de votre prochaine visite !"
                    : "Le résultat n'a pas pu être ajouté à l'historique. Merci d'en informer l'équipe EL PATRÓN.";
                validationTicket.classList.add('hidden');
            }

            openResultModal();
        }

        // Le pop-up s'ouvre automatiquement après chaque tirage : cadeau, perte ou erreur.
        function openResultModal() {
            resultModal.setAttribute('aria-hidden', 'false');
            resultModal.classList.remove('hidden');
            resultModal.classList.add('flex');

            // Rejoue l'animation premium à chaque tirage et place le focus sur Fermer.
            const resultCard = document.getElementById('resultCard');
            resultCard.classList.remove('modal-enter');
            void resultCard.offsetWidth;
            resultCard.classList.add('modal-enter');
            closeModalBtn.focus({ preventScroll: true });
        }

        function closeResultModal() {
            resultModal.setAttribute('aria-hidden', 'true');
            resultModal.classList.add('hidden');
            resultModal.classList.remove('flex');
            spinMainBtn.focus({ preventScroll: true });
        }

        function launchConfetti() {
            if (typeof confetti === 'function') {
                const palette = ['#C81D11', '#fbbf24', '#10b981', '#ffffff'];
                confetti({
                    particleCount: 150,
                    spread: 92,
                    startVelocity: 48,
                    gravity: .9,
                    scalar: 1.08,
                    origin: { y: 0.58 },
                    colors: palette,
                    ticks: 230
                });
                setTimeout(() => {
                    confetti({ particleCount: 75, angle: 58, spread: 68, startVelocity: 42, origin: { x: 0, y: .68 }, colors: palette });
                    confetti({ particleCount: 75, angle: 122, spread: 68, startVelocity: 42, origin: { x: 1, y: .68 }, colors: palette });
                }, 220);
                setTimeout(() => {
                    confetti({ particleCount: 55, spread: 110, startVelocity: 34, origin: { x: .5, y: .35 }, colors: palette, scalar: .85 });
                }, 620);
            }
        }

        /**
         * HISTORIQUE & STATISTIQUES DU PERSONNEL
         */
        function recordHistory(entry) {
            spinHistory = normalizeSpinHistory([entry, ...spinHistory]);
            try {
                localStorage.setItem('el_patron_wheel_history', JSON.stringify(spinHistory));
            } catch (e) {}
            renderHistory();
        }

        function renderHistory() {
            spinHistory = normalizeSpinHistory(spinHistory);
            const total = spinHistory.length;
            const wins = spinHistory.filter(item => item.isWin).length;

            historyBadge.textContent = total;
            statTotalSpins.textContent = total;
            statTotalWins.textContent = wins;

            if (total === 0) {
                historyList.innerHTML = `
                    <div class="text-center text-neutral-500 text-sm py-12">
                        Aucun tirage effectué pour le moment.
                    </div>
                `;
                return;
            }

            historyList.innerHTML = spinHistory.map(item => `
                <div class="p-3 rounded-2xl ${item.isWin ? 'bg-emerald-500/15 border border-emerald-500/35' : 'bg-white/5 border border-white/10'} flex items-center justify-between gap-3">
                    <div class="flex items-center gap-3">
                        <span class="text-2xl">${escapeHistoryHtml(item.icon)}</span>
                        <div>
                            <p class="text-sm font-bold ${item.isWin ? 'text-emerald-300' : 'text-neutral-300'}">${escapeHistoryHtml(item.label)}</p>
                            <p class="text-xs text-neutral-400">${escapeHistoryHtml(item.time)} ${item.code ? `• <span class="font-mono text-amber-400">${escapeHistoryHtml(item.code)}</span>` : ''}</p>
                        </div>
                    </div>
                    <span class="text-[10px] font-extrabold uppercase px-2 py-1 rounded-full ${item.isWin ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-700 text-neutral-300'}">
                        ${item.isWin ? 'GAGNÉ' : 'PERDU'}
                    </span>
                </div>
            `).join('');
        }

        // Événements
        spinMainBtn.addEventListener('click', spinWheel);
        spinCenterBtn.addEventListener('click', spinWheel);
        canvas.addEventListener('click', spinWheel);

        closeModalBtn.addEventListener('click', closeResultModal);

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !resultModal.classList.contains('hidden')) {
                closeResultModal();
            }
        });

        soundToggleBtn.addEventListener('click', () => {
            soundEnabled = !soundEnabled;
            if (soundEnabled) {
                initAudio();
                soundIcon.textContent = "🔊";
                soundText.textContent = "Son";
                soundToggleBtn.classList.remove('opacity-60');
            } else {
                soundIcon.textContent = "🔇";
                soundText.textContent = "Muet";
                soundToggleBtn.classList.add('opacity-60');
            }
        });

        staffDrawerBtn.addEventListener('click', () => {
            staffDrawerOverlay.classList.remove('hidden');
            staffDrawerOverlay.classList.add('flex');
        });

        closeDrawerBtn.addEventListener('click', () => {
            staffDrawerOverlay.classList.add('hidden');
            staffDrawerOverlay.classList.remove('flex');
        });

        staffDrawerOverlay.addEventListener('click', (e) => {
            if (e.target === staffDrawerOverlay) {
                staffDrawerOverlay.classList.add('hidden');
                staffDrawerOverlay.classList.remove('flex');
            }
        });

        resetHistoryBtn.addEventListener('click', () => {
            if (!resetArmed) {
                resetArmed = true;
                resetBtnLabel.textContent = "Cliquer encore pour confirmer";
                resetHistoryBtn.classList.add('bg-red-600', 'text-white');
                resetConfirmTimeout = setTimeout(() => {
                    resetArmed = false;
                    resetBtnLabel.textContent = "Réinitialiser l'historique";
                    resetHistoryBtn.classList.remove('bg-red-600', 'text-white');
                }, 3500);
            } else {
                clearTimeout(resetConfirmTimeout);
                resetArmed = false;
                resetBtnLabel.textContent = "Réinitialiser l'historique";
                resetHistoryBtn.classList.remove('bg-red-600', 'text-white');
                spinHistory = [];
                try {
                    localStorage.removeItem('el_patron_wheel_history');
                } catch (e) {}
                renderHistory();
            }
        });


        // Accès participant : une session sécurisée est créée après inscription.
        const registrationGate = document.getElementById('registrationGate');
        const registrationForm = document.getElementById('registrationForm');
        const registrationSubmit = document.getElementById('registrationSubmit');
        const registrationStatus = document.getElementById('registrationStatus');
        const playerWelcome = document.getElementById('playerWelcome');
        const receiptCameraButton = document.getElementById('receiptCameraButton');
        const receiptUploadButton = document.getElementById('receiptUploadButton');
        const receiptCameraInput = document.getElementById('receiptCameraInput');
        const receiptUploadInput = document.getElementById('receiptUploadInput');
        const receiptTicketNumber = document.getElementById('receiptTicketNumber');
        const receiptPreviewPanel = document.getElementById('receiptPreviewPanel');
        const receiptPreview = document.getElementById('receiptPreview');
        const receiptFileInfo = document.getElementById('receiptFileInfo');
        const receiptOcrPanel = document.getElementById('receiptOcrPanel');
        const receiptOcrStatus = document.getElementById('receiptOcrStatus');
        const receiptOcrTicket = document.getElementById('receiptOcrTicket');
        const receiptOcrAmount = document.getElementById('receiptOcrAmount');
        const receiptOcrDate = document.getElementById('receiptOcrDate');
        const receiptRemoveButton = document.getElementById('receiptRemoveButton');
        const receiptPendingNotice = document.getElementById('receiptPendingNotice');
        const receiptPendingMessage = document.getElementById('receiptPendingMessage');
        const refreshAccessButton = document.getElementById('refreshAccessButton');

        let selectedReceiptDataUrl = null;
        let selectedReceiptPreviewUrl = null;

        function setRegistrationStatus(message, success = false) {
            registrationStatus.textContent = message || '';
            registrationStatus.classList.toggle('is-success', success);
        }

        function showPendingReceipt(message) {
            registrationForm.hidden = true;
            receiptPendingNotice.hidden = false;
            receiptPendingMessage.textContent = message;
        }

        function showReceiptForm(message = '') {
            registrationForm.hidden = false;
            receiptPendingNotice.hidden = true;
            if (message) setRegistrationStatus(message);
        }

        function unlockGame(firstName) {
            playerRegistered = true;
            registrationGate.classList.add('is-hidden');
            playerWelcome.textContent = firstName ? `Bienvenue, ${firstName} !` : '';
        }

        function clearReceiptSelection() {
            selectedReceiptDataUrl = null;
            if (selectedReceiptPreviewUrl) URL.revokeObjectURL(selectedReceiptPreviewUrl);
            selectedReceiptPreviewUrl = null;
            receiptPreview.removeAttribute('src');
            receiptPreviewPanel.hidden = true;
            receiptOcrPanel.hidden = true;
            receiptOcrStatus.textContent = '';
            receiptOcrTicket.textContent = '—';
            receiptOcrAmount.textContent = '—';
            receiptOcrDate.textContent = '—';
            receiptFileInfo.textContent = '';
            receiptCameraInput.value = '';
            receiptUploadInput.value = '';
        }

        function readAsDataUrl(blob) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => reject(new Error("Impossible de lire la photo. Réessayez."));
                reader.readAsDataURL(blob);
            });
        }

        async function prepareReceiptImage(file) {
            if (!file || !file.type.startsWith('image/')) {
                throw new Error("Choisissez une photo de votre reçu.");
            }
            if (file.size > 12 * 1024 * 1024) {
                throw new Error("La photo originale est trop volumineuse. Choisissez une image de moins de 12 Mo.");
            }

            const originalUrl = URL.createObjectURL(file);
            try {
                const image = new Image();
                image.src = originalUrl;
                await new Promise((resolve, reject) => {
                    image.onload = resolve;
                    image.onerror = () => reject(new Error("Cette image ne peut pas être ouverte. Essayez une photo JPEG, PNG ou WebP."));
                });

                const maxSide = 1600;
                const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
                const width = Math.max(1, Math.round(image.naturalWidth * scale));
                const height = Math.max(1, Math.round(image.naturalHeight * scale));
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext('2d');
                if (!context) throw new Error("Impossible de préparer la photo sur cet appareil.");
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, width, height);
                context.drawImage(image, 0, 0, width, height);

                const compressed = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.78));
                if (!compressed) throw new Error("La compression de la photo a échoué.");
                if (compressed.size > 1_800_000) {
                    throw new Error("La photo reste trop volumineuse. Reprenez le reçu de plus près, avec moins d'arrière-plan.");
                }

                return {
                    dataUrl: await readAsDataUrl(compressed),
                    previewUrl: URL.createObjectURL(compressed),
                    size: compressed.size
                };
            } finally {
                URL.revokeObjectURL(originalUrl);
            }
        }

        async function handleReceiptFile(file) {
            if (!file) return;
            clearReceiptSelection();
            setRegistrationStatus("Préparation de la photo…");
            receiptCameraButton.disabled = true;
            receiptUploadButton.disabled = true;
            registrationSubmit.disabled = true;
            try {
                const prepared = await prepareReceiptImage(file);
                selectedReceiptDataUrl = prepared.dataUrl;
                selectedReceiptPreviewUrl = prepared.previewUrl;
                receiptPreview.src = selectedReceiptPreviewUrl;
                receiptPreviewPanel.hidden = false;
                receiptFileInfo.textContent = `Photo prête · ${(prepared.size / 1024).toFixed(0)} Ko`;
                receiptOcrPanel.hidden = false;
                receiptOcrStatus.textContent = "Lecture du numéro, du montant et de la date en cours…";
                try {
                    await receiptPreview.decode();
                    const { recognizeReceiptImage } = await import("./receipt-ocr.js");
                    const scan = await recognizeReceiptImage(receiptPreview);
                    const detectedTicket = scan.ticketNumber || null;
                    const typedTicket = receiptTicketNumber.value.trim();
                    if (detectedTicket && !typedTicket) receiptTicketNumber.value = detectedTicket;
                    const normalize = value => String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
                    const ticketMismatch = Boolean(detectedTicket && typedTicket && normalize(detectedTicket) !== normalize(typedTicket));
                    receiptOcrTicket.textContent = detectedTicket
                        ? detectedTicket + (ticketMismatch ? " · différent du numéro saisi" : "")
                        : "Non détecté — saisie manuelle nécessaire";
                    receiptOcrAmount.textContent = scan.amountCfa == null
                        ? "Non détecté"
                        : scan.amountCfa.toLocaleString("fr-FR") + " F CFA" +
                          (scan.amountCfa < 4000 ? " · inférieur au minimum" : " · minimum atteint");
                    receiptOcrDate.textContent = scan.date || "Non détectée";
                    const confidenceLabel = "Fiabilité indicative : " + scan.confidence + " %.";
                    const warnings = [];
                    if (ticketMismatch) warnings.push("Le numéro lu diffère du numéro saisi.");
                    if (scan.amountCfa != null && scan.amountCfa < 4000) warnings.push("Le montant lu est inférieur à 4 000 F CFA.");
                    if (scan.amountCfa == null) warnings.push("Le montant n'a pas pu être lu.");
                    if (!scan.date) warnings.push("La date n'a pas pu être lue.");
                    if (scan.confidence < 45) warnings.push("La lecture est incertaine.");
                    receiptOcrStatus.textContent = warnings.length
                        ? confidenceLabel + " " + warnings.join(" ")
                        : confidenceLabel + " Vérifiez les champs avant l'envoi.";
                } catch (ocrError) {
                    console.warn("Lecture OCR du reçu impossible:", ocrError?.message || ocrError);
                    receiptOcrStatus.textContent = "Lecture automatique indisponible. Saisissez le numéro manuellement ; le reçu sera contrôlé par l'équipe.";
                    receiptOcrTicket.textContent = "Non détecté";
                    receiptOcrAmount.textContent = "Non détecté";
                    receiptOcrDate.textContent = "Non détectée";
                }
                setRegistrationStatus("Photo ajoutée. Vérifiez le numéro détecté, le montant et la date avant l'envoi.", true);
            } catch (error) {
                clearReceiptSelection();
                setRegistrationStatus(error.message || "Impossible de préparer cette photo.");
            } finally {
                receiptCameraButton.disabled = false;
                receiptUploadButton.disabled = false;
                registrationSubmit.disabled = false;
            }
        }

        receiptCameraButton.addEventListener('click', () => receiptCameraInput.click());
        receiptUploadButton.addEventListener('click', () => receiptUploadInput.click());
        receiptCameraInput.addEventListener('change', () => handleReceiptFile(receiptCameraInput.files?.[0]));
        receiptUploadInput.addEventListener('change', () => handleReceiptFile(receiptUploadInput.files?.[0]));
        receiptRemoveButton.addEventListener('click', () => {
            clearReceiptSelection();
            setRegistrationStatus("Ajoutez une photo lisible du reçu pour continuer.");
        });
        refreshAccessButton.addEventListener('click', initializePlayerAccess);

        async function initializePlayerAccess() {
            try {
                const response = await fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' });
                if (response.ok) {
                    const session = await response.json();
                    if (session.authenticated && session.canPlay) {
                        unlockGame(session.firstName);
                        return;
                    }

                    playerRegistered = false;
                    registrationGate.classList.remove('is-hidden');
                    if (session.authenticated) {
                        document.getElementById('playerFirstName').value ||= session.firstName || '';
                        document.getElementById('playerLastName').value ||= session.lastName || '';
                        document.getElementById('playerPhone').value ||= session.phone || '';
                        document.getElementById('playerEmail').value ||= session.email || '';
                    }

                    if (session.authenticated && Number(session.pendingReceipts || 0) > 0) {
                        const reserved = Number(session.reservedReceipts || 0) > 0;
                        showPendingReceipt(
                            reserved
                                ? "Un tour est déjà réservé avec votre reçu. S'il a été interrompu, actualisez après l'expiration de la réservation."
                                : "Votre reçu a bien été reçu. L'équipe EL PATRÓN vérifie le numéro, le montant et la date. Votre tour sera débloqué après validation."
                        );
                        return;
                    }

                    showReceiptForm(
                        Number(session.rejectedReceipts || 0) > 0
                            ? "Le reçu précédent n'a pas été accepté. Vérifiez le numéro et envoyez une photo plus nette."
                            : ""
                    );
                    return;
                }
            } catch (error) {
                console.warn('Vérification de session indisponible:', error);
            }

            playerRegistered = false;
            registrationGate.classList.remove('is-hidden');
            showReceiptForm();
        }

        registrationForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            setRegistrationStatus('');
            if (!registrationForm.reportValidity()) return;

            if (!selectedReceiptDataUrl) {
                setRegistrationStatus("Ajoutez obligatoirement une photo du reçu d'achat.");
                receiptCameraButton.focus();
                return;
            }

            const formData = new FormData(registrationForm);
            const payload = {
                firstName: formData.get('firstName'),
                lastName: formData.get('lastName'),
                phone: formData.get('phone'),
                email: formData.get('email'),
                receiptTicketNumber: receiptTicketNumber.value,
                privacyConsent: document.getElementById('privacyConsent').checked,
                marketingConsent: document.getElementById('marketingConsent').checked,
                website: formData.get('website'),
                receiptDataUrl: selectedReceiptDataUrl
            };

            registrationSubmit.disabled = true;
            receiptCameraButton.disabled = true;
            receiptUploadButton.disabled = true;
            registrationSubmit.innerHTML = '<span>⌛</span> Envoi du reçu…';
            try {
                const response = await fetch('/api/participants', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify(payload)
                });
                const result = await response.json();
                if (!response.ok) throw new Error(result.error || "Envoi du reçu impossible.");
                clearReceiptSelection();
                setRegistrationStatus(result.message || "Reçu envoyé pour vérification.", true);
                showPendingReceipt(result.message || "Votre reçu est en attente de vérification par l'équipe EL PATRÓN.");
            } catch (error) {
                setRegistrationStatus(error.message || 'Une erreur est survenue. Réessayez.');
            } finally {
                registrationSubmit.disabled = false;
                receiptCameraButton.disabled = false;
                receiptUploadButton.disabled = false;
                registrationSubmit.innerHTML = '<span>🎯</span> Envoyer le reçu';
            }
        });

        initializePlayerAccess();

        // Observation automatique des dimensions pour un rendu toujours net
        const wheelObserver = new ResizeObserver(() => {
            resizeAndDrawWheel();
        });
        if (canvas.parentElement) {
            wheelObserver.observe(canvas.parentElement);
        }

        window.addEventListener('resize', resizeAndDrawWheel);
        window.addEventListener('load', () => {
            resizeAndDrawWheel();
            renderHistory();
        });
