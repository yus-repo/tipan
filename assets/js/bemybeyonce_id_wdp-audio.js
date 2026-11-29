(function ($) {
    "use strict";

    // Track active YT players to allow pause on inactive
    var activeYoutubePlayers = {};

    // Sticky Elementor Pro membuat spacer dengan meng-clone widget/section (jquery.sticky addSpacer), termasuk iframe
    // YouTube atau <audio> WDP. Iframe clone (autoplay=1) ikut berbunyi dan tidak bisa dijeda: audio dobel. Pemutar
    // di dalam spacer dilepas begitu spacer disisipkan.
    var SPACER = 'elementor-sticky__spacer';
    var lepasPemutarSpacer = function (spacer) {
        $(spacer).find('.wdp-audio-wrapper').addBack('.wdp-audio-wrapper').each(function () {
            $(this).find('iframe').attr('src', 'about:blank').remove();
            $(this).find('audio, video').each(function () {
                try { this.pause(); } catch (e) {}
                $(this).remove();
            });
        });
    };
    if (window.MutationObserver && !window.wdpAudioSpacerObserver) {
        window.wdpAudioSpacerObserver = new MutationObserver(function (mutations) {
            mutations.forEach(function (m) {
                Array.prototype.forEach.call(m.addedNodes, function (n) {
                    if (n.nodeType === 1 && n.classList && n.classList.contains(SPACER)) {
                        lepasPemutarSpacer(n);
                    }
                });
            });
        });
        window.wdpAudioSpacerObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });
    }

    var WidgetAudioHandler = function ($scope, $) {
        // Clone di dalam spacer Sticky bukan widget sungguhan: jangan buat pemutar kedua.
        if ($scope.hasClass(SPACER) || $scope.closest('.' + SPACER).length) {
            return;
        }
        var $wrapper = $scope.find('.wdp-audio-wrapper');
        if (!$wrapper.length) {
            return;
        }

        // Get elements
        var $audio = $wrapper.find('audio.wdp-audio-player');
        var isYoutube = $wrapper.data('src-type') === 'youtube';
        var $ytContainer = $wrapper.find('.wdp-youtube-container');
        
        var $ring = $wrapper.find('.wdp-audio-progress-ring');
        var $iconBox = $wrapper.find('.elementor-icon');

        // Config from data attributes
        var config = {
            id: $wrapper.data('player-id'),
            autoplay: $wrapper.data('autoplay'),
            loop: $wrapper.data('loop') === 'yes' || $wrapper.data('loop') === true,
            start: parseFloat($wrapper.data('start')) || 0,
            hasEnd: parseFloat($wrapper.data('end')) > 0 && parseFloat($wrapper.data('end')) > (parseFloat($wrapper.data('start')) || 0),
            end: parseFloat($wrapper.data('end')) || 0,
            pauseInactive: $wrapper.data('pause-inactive') === 'yes',
            circumference: parseFloat($wrapper.data('circumference')) || 0,
            animEffect: $wrapper.data('anim-effect') || 'none',
            continuousAnim: $wrapper.data('continuous-anim') === 'true'
        };

        var ytPlayer = null;
        var progressInterval = null;
        var isPlaying = false;
        var userPaused = false; // tamu menjeda lewat tombol musik: jangan diputar ulang otomatis
        var pendingPlay = false; // PD-46: diminta putar sebelum player YouTube siap
        var duration = 0;
        // Namespace event per widget: re-init di editor Elementor melepas listener lama, tidak menumpuk.
        var ns = '.wdpAudio' + String(config.id || '').replace(/[^\w-]/g, '');

        // --- Init Init ---
        if ($ring.length && config.circumference > 0) {
            $ring.css({
                'stroke-dasharray': config.circumference,
                'stroke-dashoffset': config.circumference
            });
        }

        if (config.animEffect !== 'none' && config.continuousAnim) {
            $wrapper.addClass('song-anim-' + config.animEffect + '-continuous');
        }

        // --- Core Functions ---
        var updateProgressRing = function (currentTime, totalTime) {
            if (!$ring.length || config.circumference <= 0) return;
            var startVal = config.start;
            var endVal = config.hasEnd ? config.end : totalTime;
            var timeTotal = endVal - startVal;
            var timeCurrent = currentTime - startVal;
            
            if (timeTotal > 0) {
                var progress = timeCurrent / timeTotal;
                if (progress < 0) progress = 0;
                if (progress > 1) progress = 1;
                var offset = config.circumference - (progress * config.circumference);
                $ring.css('stroke-dashoffset', offset);
            }
        };

        // Autoplay "Yes" yang diblokir browser & mode "interaction": putar pada interaksi pertama, seperti v3.
        // Hanya event yang dihitung browser sebagai aktivasi pengguna (bukan touchstart/scroll); dilepas begitu
        // musik benar-benar berputar, sehingga percobaan yang ditolak browser diulang di interaksi berikutnya.
        var unlockNs = ns + 'Unlock';
        var armAutoplayUnlock = function (force) {
            if (!force && config.autoplay !== 'yes' && config.autoplay !== 'interaction') return;
            $(document).off(unlockNs).on('click' + unlockNs + ' touchend' + unlockNs + ' keydown' + unlockNs, function () {
                if (isPlaying || userPaused) {
                    $(document).off(unlockNs);
                    return;
                }
                doPlay();
            });
        };

        var setPlayingState = function () {
            isPlaying = true;
            $(document).off(unlockNs);
            $wrapper.addClass('is-playing');
            
            if (config.animEffect !== 'none' && !config.continuousAnim) {
                $wrapper.removeClass('song-anim-' + config.animEffect);
                // trigger reflow
                void $wrapper[0].offsetWidth;
                $wrapper.addClass('song-anim-' + config.animEffect);
            }
        };

        var setPausedState = function () {
            isPlaying = false;
            $wrapper.removeClass('is-playing');
            if (config.animEffect !== 'none' && !config.continuousAnim) {
                $wrapper.removeClass('song-anim-' + config.animEffect);
            }
        };

        // Access Gate masih terkunci (tamu mengetik PIN): interaksi pertama tidak boleh memutar musik di belakang
        // gerbang. Putar sekali saat gerbang dibuka, kecuali tamu sudah menjeda musik sendiri.
        var gateNs = ns + 'Gate';
        var isBehindGate = function () {
            return $('.wdp-access-gate-wrapper').not('.wdp-gate-editor-mode, .wdp-gate-open').length > 0;
        };

        var doPlay = function () {
            if (isBehindGate()) {
                $(document).off('wdp:access_gate:unlocked' + gateNs).on('wdp:access_gate:unlocked' + gateNs, function () {
                    if (isBehindGate()) {
                        return;
                    }
                    $(document).off('wdp:access_gate:unlocked' + gateNs);
                    if (!isPlaying && !userPaused) {
                        doPlay();
                    }
                });
                return;
            }
            if (isYoutube) {
                // PD-46: status "berputar" hanya dari onStateChange PLAYING (pemutaran yang diblokir browser tidak lagi
                // dianggap berputar, sehingga ketukan berikutnya memutar, bukan menjeda). Permintaan sebelum player siap
                // disimpan lalu dijalankan di onReady.
                if (ytPlayer && typeof ytPlayer.playVideo === 'function') {
                    pendingPlay = false;
                    if(config.start > 0 && ytPlayer.getCurrentTime() < config.start) {
                        ytPlayer.seekTo(config.start, true);
                    }
                    ytPlayer.playVideo();
                } else {
                    pendingPlay = true;
                }
            } else if ($audio.length) {
                if(config.start > 0 && $audio[0].currentTime < config.start) {
                    $audio[0].currentTime = config.start;
                }
                var playPromise = $audio[0].play();
                if (playPromise !== undefined) {
                    playPromise.then(function() {
                        setPlayingState();
                    }).catch(function(error) {
                        console.log('Autoplay prevented by browser interactions logic.');
                        setPausedState();
                        if (!userPaused) armAutoplayUnlock();
                    });
                } else {
                     setPlayingState(); // fallback for old browsers
                }
            }
        };

        var doPause = function () {
            if (isYoutube) {
                if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
                    ytPlayer.pauseVideo();
                    setPausedState();
                }
            } else if ($audio.length) {
                $audio[0].pause();
                setPausedState();
            }
        };

        var handleBoundary = function(currentTime, totalDur) {
            if (config.hasEnd && currentTime >= config.end) {
                if (config.loop) {
                    if (isYoutube) { ytPlayer.seekTo(config.start, true); } 
                    else { $audio[0].currentTime = config.start; }
                } else {
                    doPause();
                    if (isYoutube) { ytPlayer.seekTo(config.start, true); } 
                    else { $audio[0].currentTime = config.start; }
                }
            }
        };

        // --- Interaction ---
        $wrapper.on('click', function (e) {
            if (isPlaying) {
                userPaused = true;
                doPause();
            } else {
                userPaused = false;
                doPlay();
            }
        });

        // --- MP3 Setup ---
        if (!isYoutube && $audio.length) {
            $audio.on('loadedmetadata', function () {
                if (config.start > 0 && this.currentTime < config.start) {
                    this.currentTime = config.start;
                }
            });

            $audio.on('timeupdate', function () {
                var cTime = this.currentTime;
                var dTime = this.duration || 0;

                if (config.start > 0 && cTime < config.start && isPlaying) {
                    this.currentTime = config.start;
                    cTime = config.start;
                }

                handleBoundary(cTime, dTime);
                if(isPlaying) {
                    updateProgressRing(cTime, dTime);
                }
            });
            
            $audio.on('ended', function() {
                if(config.loop) {
                    this.currentTime = config.start;
                    doPlay();
                } else {
                    setPausedState();
                    this.currentTime = config.start;
                }
            });

            $audio.on('play', function() { setPlayingState(); });
            $audio.on('pause', function() { setPausedState(); });

            if (config.autoplay === 'yes') {
                doPlay();
            } else if (config.autoplay === 'interaction') {
                armAutoplayUnlock();
            }
        }

        // --- YouTube Setup (Optimized for Multi-Instance & Progress Ring) ---
        if (isYoutube && $ytContainer.length) {
            var ytVideoId = $ytContainer.data('video-id');
            activeYoutubePlayers[config.id] = { player: null, config: config };

            var initYT = function() {
                ytPlayer = new YT.Player($ytContainer[0], {
                    height: '20',
                    width: '20',
                    videoId: ytVideoId,
                    playerVars: {
                        autoplay: (config.autoplay === 'yes' && !isBehindGate()) ? 1 : 0,
                        controls: 0,
                        showinfo: 0,
                        modestbranding: 1,
                        rel: 0,
                        loop: config.loop ? 1 : 0,
                        start: config.start > 0 ? config.start : undefined,
                        end: config.end > 0 ? config.end : undefined,
                        playsinline: 1
                    },
                    events: {
                        'onReady': function(event) {
                            activeYoutubePlayers[config.id].player = ytPlayer;
                            if (pendingPlay && !userPaused) {
                                doPlay();
                                // Diputar di luar ketukan tamu bisa diblokir browser: ketukan berikutnya memutar.
                                setTimeout(function () {
                                    if (!isPlaying && !userPaused) armAutoplayUnlock(true);
                                }, 1500);
                                return;
                            }
                            if (config.autoplay === 'yes' && isBehindGate()) {
                                doPlay(); // ditunda sampai Access Gate dibuka
                            } else if (config.autoplay === 'yes') {
                                ytPlayer.playVideo();
                                // YouTube tidak melempar error saat diblokir: cek apakah benar-benar berputar.
                                setTimeout(function () {
                                    if (!isPlaying && !userPaused) armAutoplayUnlock();
                                }, 1500);
                            } else if (config.autoplay === 'interaction') {
                                armAutoplayUnlock(); // doPlay() = seek + play, ditunda bila Access Gate masih terkunci
                            }
                        },
                        'onStateChange': function(event) {
                            if (event.data === YT.PlayerState.PLAYING) {
                                setPlayingState();
                                if(progressInterval) clearInterval(progressInterval);
                                // Polling for Progress Ring (since YT doesn't have timeupdate)
                                progressInterval = setInterval(function() {
                                    duration = ytPlayer.getDuration();
                                    var currTime = ytPlayer.getCurrentTime();
                                    updateProgressRing(currTime, duration);
                                    handleBoundary(currTime, duration);
                                }, 500);
                            } else if (event.data === YT.PlayerState.PAUSED || event.data === YT.PlayerState.ENDED) {
                                setPausedState();
                                if(progressInterval) clearInterval(progressInterval);
                                
                                if(event.data === YT.PlayerState.ENDED) {
                                    if(config.loop) {
                                        ytPlayer.seekTo(config.start, true);
                                        ytPlayer.playVideo();
                                    } else {
                                        ytPlayer.seekTo(config.start, true);
                                    }
                                }
                            }
                        }
                    }
                });
            };

            // Load YT Iframe API if not loaded
            if (typeof YT === 'undefined' || typeof YT.Player === 'undefined') {
                if (window.ytApiLoading === undefined) {
                    window.ytApiLoading = true;
                    var tag = document.createElement('script');
                    tag.src = "https://www.youtube.com/iframe_api";
                    var firstScriptTag = document.getElementsByTagName('script')[0];
                    firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
                    
                    window.onYouTubeIframeAPIReady = function() {
                        initYT();
                        $(document).trigger('wdpYTReady');
                    };
                } else {
                    $(document).on('wdpYTReady', initYT);
                }
            } else {
                initYT();
            }
        }

        // --- Visibility Change (Pause on Inactive) ---
        if (config.pauseInactive) {
            $(document).off('visibilitychange' + ns).on('visibilitychange' + ns, function() {
                if (document.visibilityState === "hidden") {
                    if (isPlaying) {
                        doPause();
                        $wrapper.data('resume-on-visible', true);
                    }
                } else if (document.visibilityState === "visible") {
                    if ($wrapper.data('resume-on-visible')) {
                        doPlay();
                        $wrapper.data('resume-on-visible', false);
                    }
                }
            });
        }

        // --- Global Backward Compatibility Bridge for Custom Cover Scripts ---
        var playerBridge = {
            playVideo: function () { doPlay(); },
            pauseVideo: function () { doPause(); },
            stopVideo:  function () { doPause(); }
        };
        // PD-85: beberapa widget Audio di satu halaman: jembatan global mengendalikan widget Audio PERTAMA yang terlihat
        // (yang disembunyikan per perangkat dilewati), bukan widget terakhir yang dimuat. Satu widget = perilaku lama.
        var bridges = window.wdpAudioBridges = window.wdpAudioBridges || {};
        bridges[config.id] = playerBridge;
        var primaryBridge = function () {
            var $all = $('.wdp-audio-wrapper'), $vis = $all.filter(':visible');
            return bridges[($vis.length ? $vis : $all).first().data('player-id')] || playerBridge;
        };
        window.player = window.wdpAudioPlayer = {
            playVideo:  function () { primaryBridge().playVideo(); },
            pauseVideo: function () { primaryBridge().pauseVideo(); },
            stopVideo:  function () { primaryBridge().stopVideo(); }
        };
        window.wdpPlayAudio = function () { primaryBridge().playVideo(); };
        window.wdpPauseAudio = function () { primaryBridge().pauseVideo(); };

        $(document).off('wdpPlayAudio' + ns + ' wdp_play_audio' + ns).on('wdpPlayAudio' + ns + ' wdp_play_audio' + ns, function () {
            doPlay();
        });
        $(document).off('wdpPauseAudio' + ns + ' wdp_pause_audio' + ns).on('wdpPauseAudio' + ns + ' wdp_pause_audio' + ns, function () {
            doPause();
        });

        // Tombol "Buka Undangan" kustom (template Bugoy, Invee, Kit Undangan): hanya bila Autoplay aktif,
        // sekali saja (momen membuka undangan), dan tidak menimpa jeda yang dilakukan tamu.
        var openSelector = '.btn-buka-undangan, .buka-undangan, [href*="#buka"], .btn-open, .buka-popup, .open-invitation, .btn-envelope';
        $(document).off('click' + ns);
        if (config.autoplay === 'yes' || config.autoplay === 'interaction') {
            $(document).on('click' + ns, openSelector, function () {
                $(document).off('click' + ns);
                if (!isPlaying && !userPaused) {
                    doPlay();
                }
            });
        }
    };

    var addAudioHook = function () {
        if (window.elementorFrontend && window.elementorFrontend.hooks) {
            elementorFrontend.hooks.addAction('frontend/element_ready/weddingpress-audio.default', WidgetAudioHandler);
        } else {
            $(window).on('elementor/frontend/init', addAudioHook);
        }
    };
    addAudioHook();

})(jQuery);
