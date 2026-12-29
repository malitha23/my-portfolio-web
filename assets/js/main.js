// =============================================
// 5. PORTFOLIO + REVIEW + LOG SYSTEM
// =============================================
(function portfolioAndLog() {
    const REVIEWS_KEY = 'project_reviews';
    let projects = [];
    let logFileHandle = null;

    // ----- LOG SYSTEM (File-based) -----
    async function writeLogFile(type, message, projectName = '', email = '') {
        // --- Try Google Apps Script (serverless) ---
        try {


            const formData = new URLSearchParams();
            formData.append('type', type);
            formData.append('message', message);
            formData.append('projectName', projectName || '');
            formData.append('email', email || '');
            formData.append('url', window.location.href);
            formData.append('userAgent', navigator.userAgent);
            formData.append('referrer', document.referrer || 'Direct');
            formData.append('screen', `${window.screen.width}x${window.screen.height}`);
            formData.append('language', navigator.language);
            formData.append('timezone', Intl.DateTimeFormat().resolvedOptions().timeZone);
            formData.append('timestamp', new Date().toISOString());

            const response = await fetch('https://script.google.com/macros/s/AKfycbx60Szn7dFtkMClEStIKi_TZjkwp5gsWldWlnMMQBEqsAHSYpKizAyLrmFYFNltpaoA/exec', {
                method: 'POST',
                mode: 'no-cors',   // prevents CORS errors – request still goes through
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: formData.toString()

            });


            if (response.ok) {
                const result = await response.json();
                console.log(`${type} log sent to Google Apps Script`, result);
                return; // success – stop here
            } else {
                console.warn('Apps Script responded with error, falling back...');
            }
        } catch (error) {
            console.warn('Apps Script logging failed, falling back to localStorage', error);
        }


    }


    // ----- Render logs (from localStorage fallback) -----
    function renderLogs() {
        const list = document.getElementById('logList');
        if (!list) return;

        const LOG_KEY = 'portfolio_logs';
        let logs = [];
        try {
            logs = JSON.parse(localStorage.getItem(LOG_KEY)) || [];
        } catch { logs = []; }

        if (!logs.length) {
            list.innerHTML =
                `<div class="log-entry" style="justify-content:center;color:var(--text-muted);padding:12px 0;">No activity yet.</div>`;
            return;
        }

        list.innerHTML = logs.map(log => {
            let iconClass = 'visit',
                iconSymbol = 'fa-eye';
            if (log.type === 'review') {
                iconClass = 'review';
                iconSymbol = 'fa-star';
            }
            if (log.type === 'contact') {
                iconClass = 'contact';
                iconSymbol = 'fa-envelope';
            }
            let detail = log.message;
            if (log.projectName) detail = `${log.message} (${log.projectName})`;
            return `<div class="log-entry">
                        <span class="log-icon ${iconClass}"><i class="fas ${iconSymbol}"></i></span>
                        <span>${detail}</span>
                        <span class="log-time">${log.timestamp}</span>
                    </div>`;
        }).join('');
    }

    // ----- Add log entry (unified) -----
    function addLogEntry(type, message, projectName = '', email = '') {
        // Try file-based logging first
        writeLogFile(type, message, projectName, email);

        // Also store in localStorage for display
        // const LOG_KEY = 'portfolio_logs';
        // try {
        //     const logs = JSON.parse(localStorage.getItem(LOG_KEY)) || [];
        //     const timestamp = new Date().toLocaleString();
        //     logs.unshift({ type, message, projectName, timestamp });
        //     if (logs.length > 50) logs.pop();
        //     localStorage.setItem(LOG_KEY, JSON.stringify(logs));
        //     renderLogs();
        // } catch (e) {
        //     console.warn('Could not save log to localStorage:', e);
        // }
    }

    // ----- HELPER: ESCAPE HTML -----
    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ----- HELPER: PARSE VIDEO LINK (GOOGLE DRIVE, YOUTUBE, LOOM, VIMEO, DIRECT MP4/WEBM) -----
    function parseVideoSource(url) {
        if (!url) return null;
        const clean = String(url).trim();
        if (!clean) return null;

        // 1. Direct video file (.mp4, .webm, .mov, .ogg, .m4v)
        if (/\.(mp4|webm|mov|ogg|m4v)(\?.*)?$/i.test(clean)) {
            return { kind: 'direct', embedUrl: clean, externalUrl: clean, provider: 'Video' };
        }

        // 2. Google Drive share / preview / open / uc links
        if (/drive\.google\.com/i.test(clean)) {
            let fileId = null;
            const mFile = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
            const mId = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/);
            if (mFile) fileId = mFile[1];
            else if (mId) fileId = mId[1];

            if (fileId) {
                return {
                    kind: 'iframe',
                    embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
                    externalUrl: `https://drive.google.com/file/d/${fileId}/view`,
                    provider: 'Drive'
                };
            }
            return { kind: 'iframe', embedUrl: clean, externalUrl: clean, provider: 'Drive' };
        }

        // 3. YouTube (watch, youtu.be, shorts, embed)
        const ytMatch = clean.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i);
        if (ytMatch) {
            return {
                kind: 'iframe',
                embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
                externalUrl: clean,
                provider: 'YouTube'
            };
        }

        // 4. Loom
        const loomMatch = clean.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]+)/i);
        if (loomMatch) {
            return {
                kind: 'iframe',
                embedUrl: `https://www.loom.com/embed/${loomMatch[1]}`,
                externalUrl: clean,
                provider: 'Loom'
            };
        }

        // 5. Vimeo
        const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
        if (vimeoMatch) {
            return {
                kind: 'iframe',
                embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
                externalUrl: clean,
                provider: 'Vimeo'
            };
        }

        return null;
    }

    function isVideoUrl(url) {
        return parseVideoSource(url) !== null;
    }

    // ----- HELPER: NORMALIZE PROJECT GALLERY (IMAGES + VIDEOS) -----
    function getProjectGallery(project) {
        const items = [];

        // Include dedicated demo_video if present
        const demoVideoUrl = project.demo_video ? String(project.demo_video).trim() : '';
        if (demoVideoUrl) {
            const parsed = parseVideoSource(demoVideoUrl) || {
                kind: 'iframe',
                embedUrl: demoVideoUrl,
                externalUrl: demoVideoUrl,
                provider: 'Video'
            };
            items.push({
                type: 'video',
                src: demoVideoUrl,
                caption: project.demo_video_caption ? String(project.demo_video_caption).trim() : 'Screen Recording Demo',
                videoMeta: parsed
            });
        }

        const rawGallery = Array.isArray(project.gallery) ? project.gallery : [];
        rawGallery.forEach((item, idx) => {
            let src = '';
            let caption = '';
            let explicitType = '';

            if (typeof item === 'string' && item.trim()) {
                src = item.trim();
                caption = `Screen ${idx + 1}`;
            } else if (item && typeof item === 'object' && item.src && String(item.src).trim()) {
                src = String(item.src).trim();
                caption = item.caption ? String(item.caption).trim() : '';
                explicitType = item.type ? String(item.type).toLowerCase() : '';
            }
            if (!src) return;

            // Avoid duplicating demo_video if already in gallery
            if (demoVideoUrl && src === demoVideoUrl) return;

            const parsedVideo = parseVideoSource(src);
            const isVideo = explicitType === 'video' || parsedVideo !== null;

            if (isVideo) {
                items.push({
                    type: 'video',
                    src,
                    caption: caption || 'Video Demo',
                    videoMeta: parsedVideo || {
                        kind: 'iframe',
                        embedUrl: src,
                        externalUrl: src,
                        provider: 'Video'
                    }
                });
            } else {
                items.push({
                    type: 'image',
                    src,
                    caption
                });
            }
        });

        if (items.length > 0) {
            return items;
        }
        if (project.image) {
            return [{ type: 'image', src: project.image, caption: 'Main Preview' }];
        }
        return [];
    }

    // ----- FETCH PROJECTS FROM JSON -----
    async function fetchProjects() {
        const loader = document.getElementById('pageLoader');
        if (loader) loader.classList.remove('hidden');
        try {
            const response = await fetch('assets/data/projects.json?v=' + Date.now(), { cache: 'no-store' });
            if (!response.ok) throw new Error('Failed to load projects');
            projects = await response.json();
            updateFilterCounts();
            renderProjects('all');
            setupFilterButtons();
            setupGalleryModal();
            setupReviewModal();
            renderLogs();
            setupContactForm();
        } catch (error) {
            console.error('Error loading projects:', error);
            document.getElementById('portfolioGrid').innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-secondary);">
                    <i class="fas fa-exclamation-triangle" style="font-size:40px;color:var(--secondary);"></i>
                    <p>Failed to load projects. Please try again later.</p>
                </div>
            `;
        } finally {
            if (loader) loader.classList.add('hidden');
        }
    }

    // ----- RENDER PORTFOLIO (UPDATED WITH GALLERY SCREENS & VIDEO PREVIEW SUPPORT) -----
    const grid = document.getElementById('portfolioGrid');

    function renderProjects(filter = 'all') {
        const filtered = filter === 'all' ? projects : projects.filter(p => p.category === filter);
        if (!filtered.length) {
            grid.innerHTML = `
                <div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--text-secondary);">
                    <i class="fas fa-folder-open" style="font-size:40px;color:var(--text-muted);"></i>
                    <p>No projects found in this category.</p>
                </div>
            `;
            return;
        }
        grid.innerHTML = filtered.map((p, index) => {
            const mediaItems = getProjectGallery(p);
            const hasExplicitMedia = (Array.isArray(p.gallery) && p.gallery.length > 0) || Boolean(p.demo_video && String(p.demo_video).trim());
            const screenCount = hasExplicitMedia ? mediaItems.filter(m => m.type === 'image').length : 0;
            const videoCount = hasExplicitMedia ? mediaItems.filter(m => m.type === 'video').length : 0;
            const firstVideoIndex = mediaItems.findIndex(m => m.type === 'video');

            let overlayText = 'View Preview';
            if (screenCount > 0 && videoCount > 0) {
                overlayText = `View ${screenCount} Screen${screenCount > 1 ? 's' : ''} & Video`;
            } else if (screenCount > 0) {
                overlayText = `View ${screenCount} Screen${screenCount > 1 ? 's' : ''}`;
            } else if (videoCount > 0) {
                overlayText = 'Watch Video Demo';
            }

            return `
            <div class="portfolio-item" data-id="${p.id}" data-category="${escapeHtml(p.category)}" style="animation-delay: ${index * 0.05}s;">
                <div class="thumb">
                    <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.title)}" loading="lazy" />
                    ${(screenCount > 0 || videoCount > 0) ? `
                        <div class="thumb-badges">
                            ${videoCount > 0 ? `
                                <span class="video-count-badge">
                                    <i class="fas fa-play"></i> ${videoCount > 1 ? `${videoCount} Videos` : 'Video'}
                                </span>
                            ` : ''}
                            ${screenCount > 0 ? `
                                <span class="gallery-count-badge">
                                    <i class="fas fa-images"></i> ${screenCount} Screen${screenCount > 1 ? 's' : ''}
                                </span>
                            ` : ''}
                        </div>
                    ` : ''}
                    <div class="overlay">
                        <i class="fas ${videoCount > 0 && screenCount === 0 ? 'fa-play' : 'fa-images'}"></i>
                        <span class="overlay-label">${overlayText}</span>
                    </div>
                </div>
                <div class="info">
                    <span class="tag">${escapeHtml(p.tag)}</span>
                    <h5>${escapeHtml(p.title)}</h5>
                    <p>${escapeHtml(p.desc)}</p>
                    
                    <!-- Technologies -->
                    ${p.technologies && p.technologies.length > 0 ? `
                        <div style="font-size:12px;color:var(--text-muted);margin:6px 0;line-height:1.6;">
                            ${p.technologies.slice(0, 4).map(t => escapeHtml(t)).join(' · ')}
                            ${p.technologies.length > 4 ? ` · +${p.technologies.length - 4} more` : ''}
                        </div>
                    ` : ''}
                    
                    <!-- Links -->
                    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
                        ${p.github_frontend ? `<a href="${escapeHtml(p.github_frontend)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> Frontend</a>` : ''}
                        ${p.github_backend ? `<a href="${escapeHtml(p.github_backend)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> Backend</a>` : ''}
                        ${p.live_demo ? `<a href="${escapeHtml(p.live_demo)}" target="_blank" rel="noopener noreferrer" class="btn-link live"><i class="fas fa-external-link-alt"></i> Live Demo</a>` : ''}
                        ${p.link && !p.github_frontend && !p.github_backend ? `<a href="${escapeHtml(p.link)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> View Project</a>` : ''}
                    </div>
                    
                    <div class="card-actions-row">
                        <button type="button" class="gallery-open-btn" data-id="${p.id}">
                            <i class="fas fa-images"></i> ${screenCount > 0 ? `Gallery (${screenCount})` : 'Preview'}
                        </button>
                        ${firstVideoIndex !== -1 ? `
                            <button type="button" class="video-open-btn" data-id="${p.id}" data-video-index="${firstVideoIndex}">
                                <i class="fas fa-play-circle"></i> ${videoCount > 1 ? `Videos (${videoCount})` : 'Watch Video'}
                            </button>
                        ` : ''}
                        <button type="button" class="review-btn" data-id="${p.id}" data-title="${escapeHtml(p.title)}">
                            <i class="fas fa-star"></i> Review
                        </button>
                    </div>
                </div>
            </div>
        `;
        }).join('');

        // Click anywhere on card (except action links, review button, & video button) -> open Project Gallery Modal
        grid.querySelectorAll('.portfolio-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (e.target.closest('.review-btn') || e.target.closest('.btn-link') || e.target.closest('.video-open-btn')) return;
                const id = parseInt(item.dataset.id, 10);
                const project = projects.find(p => p.id === id);
                if (project) {
                    const media = getProjectGallery(project);
                    const firstImgIdx = media.findIndex(m => m.type === 'image');
                    openGalleryModal(project, firstImgIdx !== -1 ? firstImgIdx : 0);
                }
            });
        });

        // Dedicated Watch Video button -> opens gallery modal directly on the Video preview slide
        grid.querySelectorAll('.video-open-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id, 10);
                const videoIdx = parseInt(btn.dataset.videoIndex, 10) || 0;
                const project = projects.find(p => p.id === id);
                if (project) {
                    openGalleryModal(project, videoIdx);
                }
            });
        });

        // Review buttons
        grid.querySelectorAll('.review-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = parseInt(btn.dataset.id, 10);
                const title = btn.dataset.title;
                openReviewModal(id, title);
            });
        });
    }

    // ----- PROJECT GALLERY MODAL (IMAGES + VIDEO PREVIEW) -----
    let galleryModal, galleryProjectTag, galleryProjectTitle, galleryCounter,
        galleryMainImage, galleryVideoWrap, galleryVideoIframe, galleryVideoPlayer,
        galleryVideoExternal, galleryCaption, galleryThumbs, galleryProjectDesc,
        galleryProjectTech, galleryProjectLinks, galleryPrevBtn, galleryNextBtn,
        galleryZoomBtn, closeGalleryBtn, galleryReviewBtn, galleryStage,
        galleryLightbox, lightboxImage, lightboxCaption, closeLightboxBtn,
        lightboxPrevBtn, lightboxNextBtn;

    let activeGalleryProject = null;
    let activeGalleryScreens = [];
    let activeGalleryIndex = 0;

    function setupGalleryModal() {
        galleryModal = document.getElementById('projectGalleryModal');
        if (!galleryModal) return;

        galleryProjectTag = document.getElementById('galleryProjectTag');
        galleryProjectTitle = document.getElementById('galleryProjectTitle');
        galleryCounter = document.getElementById('galleryCounter');
        galleryMainImage = document.getElementById('galleryMainImage');
        galleryVideoWrap = document.getElementById('galleryVideoWrap');
        galleryVideoIframe = document.getElementById('galleryVideoIframe');
        galleryVideoPlayer = document.getElementById('galleryVideoPlayer');
        galleryVideoExternal = document.getElementById('galleryVideoExternal');
        galleryCaption = document.getElementById('galleryCaption');
        galleryThumbs = document.getElementById('galleryThumbs');
        galleryProjectDesc = document.getElementById('galleryProjectDesc');
        galleryProjectTech = document.getElementById('galleryProjectTech');
        galleryProjectLinks = document.getElementById('galleryProjectLinks');
        galleryPrevBtn = document.getElementById('galleryPrev');
        galleryNextBtn = document.getElementById('galleryNext');
        galleryZoomBtn = document.getElementById('galleryZoomBtn');
        closeGalleryBtn = document.getElementById('closeGalleryModal');
        galleryReviewBtn = document.getElementById('galleryReviewBtn');
        galleryStage = document.getElementById('galleryStage');

        galleryLightbox = document.getElementById('galleryLightbox');
        lightboxImage = document.getElementById('lightboxImage');
        lightboxCaption = document.getElementById('lightboxCaption');
        closeLightboxBtn = document.getElementById('closeGalleryLightbox');
        lightboxPrevBtn = document.getElementById('lightboxPrev');
        lightboxNextBtn = document.getElementById('lightboxNext');

        closeGalleryBtn.addEventListener('click', closeGalleryModal);
        galleryModal.addEventListener('click', (e) => {
            if (e.target === galleryModal) closeGalleryModal();
        });

        galleryPrevBtn.addEventListener('click', () => stepGallery(-1));
        galleryNextBtn.addEventListener('click', () => stepGallery(1));

        galleryZoomBtn.addEventListener('click', openLightbox);
        galleryMainImage.addEventListener('click', openLightbox);

        if (galleryLightbox) {
            closeLightboxBtn.addEventListener('click', closeLightbox);
            galleryLightbox.addEventListener('click', (e) => {
                if (e.target === galleryLightbox) closeLightbox();
            });
            lightboxPrevBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                stepGallery(-1);
            });
            lightboxNextBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                stepGallery(1);
            });
        }

        galleryReviewBtn.addEventListener('click', () => {
            if (activeGalleryProject) {
                openReviewModal(activeGalleryProject.id, activeGalleryProject.title);
            }
        });

        // Keyboard navigation
        document.addEventListener('keydown', (e) => {
            if (!galleryModal.classList.contains('active')) return;
            if (e.key === 'Escape') {
                if (galleryLightbox && galleryLightbox.classList.contains('active')) {
                    closeLightbox();
                } else {
                    closeGalleryModal();
                }
            } else if (e.key === 'ArrowLeft') {
                stepGallery(-1);
            } else if (e.key === 'ArrowRight') {
                stepGallery(1);
            }
        });

        // Touch swipe support on stage
        let touchStartX = 0;
        let touchEndX = 0;
        galleryStage.addEventListener('touchstart', (e) => {
            touchStartX = e.changedTouches[0].screenX;
        }, { passive: true });
        galleryStage.addEventListener('touchend', (e) => {
            touchEndX = e.changedTouches[0].screenX;
            const delta = touchEndX - touchStartX;
            if (Math.abs(delta) > 45) {
                stepGallery(delta < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    function stopActiveVideo() {
        if (galleryVideoIframe) {
            galleryVideoIframe.src = '';
            galleryVideoIframe.classList.add('hidden');
        }
        if (galleryVideoPlayer) {
            try { galleryVideoPlayer.pause(); } catch (_) {}
            galleryVideoPlayer.removeAttribute('src');
            galleryVideoPlayer.load();
            galleryVideoPlayer.classList.add('hidden');
        }
        if (galleryVideoExternal) {
            galleryVideoExternal.classList.add('hidden');
        }
        if (galleryVideoWrap) {
            galleryVideoWrap.classList.add('hidden');
        }
    }

    function openGalleryModal(project, startIndex = 0) {
        if (!galleryModal) return;
        activeGalleryProject = project;
        activeGalleryScreens = getProjectGallery(project);
        activeGalleryIndex = Math.max(0, Math.min(startIndex, activeGalleryScreens.length - 1));

        galleryProjectTag.textContent = project.tag || project.category || 'Project';
        galleryProjectTitle.textContent = project.title || 'Project Gallery';
        galleryProjectDesc.textContent = project.desc || '';

        // Full technologies list
        const techs = Array.isArray(project.technologies) ? project.technologies : [];
        galleryProjectTech.innerHTML = techs.map(t => `<span class="gallery-tech-pill">${escapeHtml(t)}</span>`).join('');

        // Links
        const linksHtml = [];
        if (project.github_frontend) {
            linksHtml.push(`<a href="${escapeHtml(project.github_frontend)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> Frontend</a>`);
        }
        if (project.github_backend) {
            linksHtml.push(`<a href="${escapeHtml(project.github_backend)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> Backend</a>`);
        }
        if (project.live_demo) {
            linksHtml.push(`<a href="${escapeHtml(project.live_demo)}" target="_blank" rel="noopener noreferrer" class="btn-link live"><i class="fas fa-external-link-alt"></i> Live Demo</a>`);
        }
        if (project.link && !project.github_frontend && !project.github_backend) {
            linksHtml.push(`<a href="${escapeHtml(project.link)}" target="_blank" rel="noopener noreferrer" class="btn-link"><i class="fab fa-github"></i> View Project</a>`);
        }
        galleryProjectLinks.innerHTML = linksHtml.join('');

        // Thumbnails
        const multiple = activeGalleryScreens.length > 1;
        galleryPrevBtn.classList.toggle('hidden', !multiple);
        galleryNextBtn.classList.toggle('hidden', !multiple);
        if (lightboxPrevBtn) lightboxPrevBtn.classList.toggle('hidden', !multiple);
        if (lightboxNextBtn) lightboxNextBtn.classList.toggle('hidden', !multiple);

        if (multiple) {
            galleryThumbs.classList.remove('hidden');
            galleryThumbs.innerHTML = activeGalleryScreens.map((screen, idx) => {
                const isActive = idx === activeGalleryIndex ? 'active' : '';
                if (screen.type === 'video') {
                    const provider = screen.videoMeta?.provider || 'Video';
                    return `
                        <button type="button" class="gallery-thumb-item is-video ${isActive}" data-index="${idx}" title="${escapeHtml(screen.caption || 'Video Demo')}">
                            <i class="fas fa-play-circle"></i>
                            <span>${escapeHtml(provider)}</span>
                        </button>
                    `;
                }
                return `
                    <button type="button" class="gallery-thumb-item ${isActive}" data-index="${idx}" title="${escapeHtml(screen.caption || `Screen ${idx + 1}`)}">
                        <img src="${escapeHtml(screen.src)}" alt="${escapeHtml(screen.caption || `Screen ${idx + 1}`)}" loading="lazy" />
                    </button>
                `;
            }).join('');

            galleryThumbs.querySelectorAll('.gallery-thumb-item').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = parseInt(btn.dataset.index, 10);
                    showGalleryScreen(idx);
                });
            });
        } else {
            galleryThumbs.classList.add('hidden');
            galleryThumbs.innerHTML = '';
        }

        showGalleryScreen(activeGalleryIndex, true);
        galleryModal.classList.add('active');
        galleryModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function showGalleryScreen(index, instant = false) {
        if (!activeGalleryScreens.length) return;
        const total = activeGalleryScreens.length;
        activeGalleryIndex = ((index % total) + total) % total;
        const current = activeGalleryScreens[activeGalleryIndex];

        galleryCounter.textContent = `${activeGalleryIndex + 1} / ${total}`;

        const applyScreen = () => {
            if (current.type === 'video') {
                closeLightbox();
                galleryMainImage.classList.add('hidden');
                galleryMainImage.classList.remove('switching');
                if (galleryZoomBtn) galleryZoomBtn.classList.add('hidden');

                stopActiveVideo();
                if (galleryVideoWrap) galleryVideoWrap.classList.remove('hidden');

                const meta = current.videoMeta || parseVideoSource(current.src) || {
                    kind: 'iframe',
                    embedUrl: current.src,
                    externalUrl: current.src,
                    provider: 'Video'
                };

                if (meta.kind === 'direct' && galleryVideoPlayer) {
                    galleryVideoPlayer.src = meta.embedUrl;
                    galleryVideoPlayer.classList.remove('hidden');
                } else if (galleryVideoIframe) {
                    galleryVideoIframe.src = meta.embedUrl;
                    galleryVideoIframe.classList.remove('hidden');
                }

                if (galleryVideoExternal && meta.externalUrl) {
                    galleryVideoExternal.href = meta.externalUrl;
                    galleryVideoExternal.classList.remove('hidden');
                }

                galleryCaption.textContent = current.caption || `${meta.provider} Screen Recording`;
            } else {
                stopActiveVideo();
                galleryMainImage.classList.remove('hidden');
                if (galleryZoomBtn) galleryZoomBtn.classList.remove('hidden');

                galleryMainImage.src = current.src;
                galleryMainImage.alt = current.caption || `${activeGalleryProject.title} - Screen ${activeGalleryIndex + 1}`;
                galleryCaption.textContent = current.caption || '';
                galleryMainImage.classList.remove('switching');

                if (galleryLightbox && galleryLightbox.classList.contains('active')) {
                    lightboxImage.src = current.src;
                    lightboxImage.alt = galleryMainImage.alt;
                    lightboxCaption.textContent = current.caption || `${activeGalleryIndex + 1} / ${total}`;
                }
            }
        };

        if (instant || current.type === 'video') {
            applyScreen();
        } else {
            galleryMainImage.classList.add('switching');
            setTimeout(applyScreen, 130);
        }

        // Update active thumbnail
        galleryThumbs.querySelectorAll('.gallery-thumb-item').forEach((thumb, idx) => {
            const isActive = idx === activeGalleryIndex;
            thumb.classList.toggle('active', isActive);
            if (isActive) {
                thumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        });
    }

    function stepGallery(delta) {
        if (activeGalleryScreens.length <= 1) return;
        showGalleryScreen(activeGalleryIndex + delta);
    }

    function openLightbox() {
        if (!galleryLightbox || !activeGalleryScreens.length) return;
        const current = activeGalleryScreens[activeGalleryIndex];
        if (!current || current.type === 'video') return;
        lightboxImage.src = current.src;
        lightboxImage.alt = current.caption || activeGalleryProject.title;
        lightboxCaption.textContent = current.caption || `${activeGalleryIndex + 1} / ${activeGalleryScreens.length}`;
        galleryLightbox.classList.add('active');
        galleryLightbox.setAttribute('aria-hidden', 'false');
    }

    function closeLightbox() {
        if (!galleryLightbox) return;
        galleryLightbox.classList.remove('active');
        galleryLightbox.setAttribute('aria-hidden', 'true');
    }

    function closeGalleryModal() {
        stopActiveVideo();
        closeLightbox();
        if (!galleryModal) return;
        galleryModal.classList.remove('active');
        galleryModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    // ----- UPDATE CATEGORY FILTER COUNTS -----
    function updateFilterCounts() {
        document.querySelectorAll('.filter-count[data-count-for]').forEach(badge => {
            const cat = badge.dataset.countFor;
            const count = cat === 'all'
                ? projects.length
                : projects.filter(p => p.category === cat).length;
            badge.textContent = count;
        });
    }

    // ----- FILTER BUTTONS WITH ANIMATION -----
    function setupFilterButtons() {
        const filterBtns = document.querySelectorAll('.filter-btn');
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                filterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                // Add filtering class for animation
                grid.classList.add('filtering');

                const filter = btn.dataset.filter;
                const items = grid.querySelectorAll('.portfolio-item');

                items.forEach((item, index) => {
                    const category = item.dataset.category || 'all';
                    if (filter === 'all' || category === filter) {
                        item.style.display = 'block';
                        item.style.animation = 'none';
                        // Force reflow
                        void item.offsetHeight;
                        item.style.animation = `portfolioItem 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards`;
                        item.style.animationDelay = `${index * 0.05}s`;
                    } else {
                        item.style.display = 'none';
                    }
                });

                // Remove filtering class after animation
                setTimeout(() => {
                    grid.classList.remove('filtering');
                }, 600);
            });
        });
    }

    // ----- REVIEW MODAL -----
    let currentProjectId = null;
    let selectedRating = 0;
    let modal, modalProjectName, starContainer, reviewComment, submitReviewBtn, closeModalBtn;

    function setupReviewModal() {
        modal = document.getElementById('reviewModal');
        modalProjectName = document.getElementById('modalProjectName');
        starContainer = document.getElementById('starContainer');
        reviewComment = document.getElementById('reviewComment');
        submitReviewBtn = document.getElementById('submitReview');
        closeModalBtn = document.getElementById('closeModal');

        starContainer.querySelectorAll('i').forEach(star => {
            star.addEventListener('click', () => {
                const val = parseInt(star.dataset.value);
                selectedRating = val;
                starContainer.querySelectorAll('i').forEach(s => {
                    s.classList.toggle('active', parseInt(s.dataset.value) <= val);
                });
            });
            star.addEventListener('mouseenter', () => {
                const val = parseInt(star.dataset.value);
                starContainer.querySelectorAll('i').forEach(s => {
                    s.classList.toggle('active', parseInt(s.dataset.value) <= val);
                });
            });
            star.addEventListener('mouseleave', () => {
                starContainer.querySelectorAll('i').forEach(s => {
                    s.classList.toggle('active', parseInt(s.dataset.value) <= selectedRating);
                });
            });
        });

        closeModalBtn.addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

        submitReviewBtn.addEventListener('click', () => {
            if (selectedRating === 0) { alert('Please select a star rating.'); return; }
            const comment = reviewComment.value.trim() || 'No comment.';
            const project = projects.find(p => p.id === currentProjectId);
            const projectName = project ? project.title : 'Unknown project';

            const reviews = JSON.parse(localStorage.getItem(REVIEWS_KEY) || '[]');
            reviews.push({
                projectId: currentProjectId, projectName, rating: selectedRating, comment,
                timestamp: new Date().toISOString()
            });
            localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews));

            addLogEntry('review', `Reviewed "${projectName}" with ${selectedRating}★`, projectName);
            alert('Thank you for your review!');
            closeModal();
        });
    }

    function openReviewModal(id, title) {
        currentProjectId = id;
        modalProjectName.textContent = title;
        selectedRating = 0;
        reviewComment.value = '';
        starContainer.querySelectorAll('i').forEach(s => s.classList.remove('active'));
        modal.classList.add('active');
    }

    function closeModal() { if (modal) modal.classList.remove('active'); }

    // ----- CONTACT FORM -----
    function setupContactForm() {
        const contactForm = document.getElementById('contactForm');
        const contactStatus = document.getElementById('contactStatus');
        const submitBtn = document.getElementById('contactSubmit');

        contactForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const name = document.getElementById('contactName').value.trim();
            const email = document.getElementById('contactEmail').value.trim();
            const message = document.getElementById('contactMessage').value.trim();

            if (!name || !email || !message) {
                contactStatus.textContent = 'Please fill all fields.';
                contactStatus.style.color = 'var(--secondary)';
                return;
            }

            // ==============================
            // SHOW LOADER
            // ==============================
            submitBtn.disabled = true;

            const originalText = submitBtn.innerHTML;

            submitBtn.innerHTML = `
            <i class="fas fa-spinner fa-spin"></i>
            Sending...
        `;

            contactStatus.textContent = '';

            try {
                // Small delay for loader visibility
                await new Promise(resolve => setTimeout(resolve, 800));

                // ==============================
                // ADD LOG
                // ==============================
                addLogEntry(
                    'contact',
                    `Message from ${name} (${email}): ${message}`
                );

                // ==============================
                // SAVE MESSAGE
                // ==============================
                const messages = JSON.parse(
                    localStorage.getItem('contact_messages') || '[]'
                );

                messages.push({
                    name,
                    email,
                    message,
                    timestamp: new Date().toISOString()
                });

                localStorage.setItem(
                    'contact_messages',
                    JSON.stringify(messages)
                );

                // ==============================
                // SUCCESS
                // ==============================
                contactStatus.textContent =
                    'Message sent successfully!';

                contactStatus.style.color = '#22C55E';

                contactForm.reset();

            } catch (error) {

                console.error('Contact form error:', error);

                contactStatus.textContent =
                    'Something went wrong. Please try again.';

                contactStatus.style.color =
                    'var(--secondary)';

            } finally {

                // ==============================
                // HIDE LOADER
                // ==============================
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalText;
            }
        });
    }

    // ----- ADD CSS FOR LINK BUTTONS -----
    function addLinkStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .btn-link {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 4px 12px;
                border-radius: 100px;
                font-size: 11px;
                font-weight: 500;
                color: var(--text-secondary);
                background: rgba(255,255,255,0.04);
                border: 1px solid var(--border-color);
                transition: var(--transition);
                text-decoration: none;
            }
            .btn-link:hover {
                color: var(--text-primary);
                border-color: var(--primary-light);
                background: rgba(124,58,237,0.08);
            }
            .btn-link.live {
                color: #22C55E;
                border-color: rgba(34,197,94,0.2);
            }
            .btn-link.live:hover {
                border-color: #22C55E;
                background: rgba(34,197,94,0.08);
            }
        `;
        document.head.appendChild(style);
    }

    // ----- INIT -----
    // Visit log (once per session)
    if (!sessionStorage.getItem('visit_logged_final')) {
        setTimeout(() => {
            addLogEntry('visit', 'Visited portfolio');
            sessionStorage.setItem('visit_logged_final', 'true');
        }, 500);
    }

    addLinkStyles();
    fetchProjects();
})();

// =============================================
// TYPING ANIMATION
// =============================================
(function typingAnimation() {
    const typingText = document.getElementById('typingText');
    if (!typingText) return;

    const roles = [
        'Mobile Developer',
        'Web Developer',
        'Software Engineer',
        'Full Stack Developer',
        'Flutter Developer',
        'React Native Developer'
    ];

    let roleIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    let isPaused = false;

    function typeEffect() {
        const currentRole = roles[roleIndex];

        if (!isDeleting && !isPaused) {
            typingText.textContent = currentRole.substring(0, charIndex + 1);
            charIndex++;

            if (charIndex === currentRole.length) {
                isPaused = true;
                setTimeout(() => {
                    isPaused = false;
                    isDeleting = true;
                    setTimeout(typeEffect, 100);
                }, 2000);
                return;
            }

            setTimeout(typeEffect, 80 + Math.random() * 40);
        } else if (isDeleting && !isPaused) {
            typingText.textContent = currentRole.substring(0, charIndex - 1);
            charIndex--;

            if (charIndex === 0) {
                isDeleting = false;
                roleIndex = (roleIndex + 1) % roles.length;
                setTimeout(typeEffect, 300);
                return;
            }

            setTimeout(typeEffect, 40 + Math.random() * 30);
        }
    }

    setTimeout(typeEffect, 1000);
})();

// =============================================
// SKILLS PROGRESS BARS ANIMATION
// =============================================
(function animateSkillBars() {
    const skillItems = document.querySelectorAll('.skill-item');

    if (!skillItems.length) return;

    function animateBar(item) {
        const fill = item.querySelector('.fill');
        if (!fill) return;

        const width = parseInt(item.dataset.width) || 0;
        fill.style.width = '0%';

        requestAnimationFrame(() => {
            fill.style.transition = 'width 1.5s cubic-bezier(0.22, 1, 0.36, 1)';
            fill.style.width = width + '%';
        });
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const item = entry.target;
                if (!item.classList.contains('animated')) {
                    animateBar(item);
                    item.classList.add('animated');
                }
            }
        });
    }, {
        threshold: 0.3,
        rootMargin: '0px 0px -50px 0px'
    });

    skillItems.forEach(item => {
        observer.observe(item);

        const rect = item.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) {
            setTimeout(() => {
                if (!item.classList.contains('animated')) {
                    animateBar(item);
                    item.classList.add('animated');
                }
            }, 300);
        }
    });

    let scrollTimeout;
    window.addEventListener('scroll', () => {
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
            skillItems.forEach(item => {
                if (!item.classList.contains('animated')) {
                    const rect = item.getBoundingClientRect();
                    if (rect.top < window.innerHeight - 100) {
                        animateBar(item);
                        item.classList.add('animated');
                    }
                }
            });
        }, 100);
    });

    console.log('✅ Skill bars animation initialized');
})();

// =============================================
// ABOUT SECTION SCROLL ANIMATION
// =============================================
(function aboutAnimation() {
    const animatedElements = document.querySelectorAll('.animate-on-scroll');

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const element = entry.target;
                const delay = parseInt(element.dataset.delay) || 0;

                setTimeout(() => {
                    element.classList.add('visible');
                }, delay);
            }
        });
    }, {
        threshold: 0.15,
        rootMargin: '0px 0px -50px 0px'
    });

    animatedElements.forEach(el => {
        observer.observe(el);
    });

    setTimeout(() => {
        animatedElements.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.top < window.innerHeight - 100) {
                const delay = parseInt(el.dataset.delay) || 0;
                setTimeout(() => {
                    el.classList.add('visible');
                }, delay);
            }
        });
    }, 300);

    console.log('✅ About section animations initialized');
})();

// =============================================
// SERVICES SECTION SCROLL ANIMATION
// =============================================
(function servicesAnimation() {
    const serviceCards = document.querySelectorAll('.service-card');

    if (!serviceCards.length) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const card = entry.target;
                card.classList.add('visible');
            }
        });
    }, {
        threshold: 0.15,
        rootMargin: '0px 0px -50px 0px'
    });

    serviceCards.forEach((card, index) => {
        card.style.opacity = '0';
        card.style.transform = 'translateY(40px)';
        card.style.transition = `all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) ${index * 0.08}s`;
        observer.observe(card);
    });

    // Check for cards already in view
    setTimeout(() => {
        serviceCards.forEach(card => {
            const rect = card.getBoundingClientRect();
            if (rect.top < window.innerHeight - 100) {
                card.classList.add('visible');
            }
        });
    }, 300);

    console.log('✅ Services section animations initialized');
})();

// =============================================
// PORTFOLIO ITEM ANIMATION KEYFRAMES
// =============================================
(function addPortfolioKeyframes() {
    const style = document.createElement('style');
    style.textContent = `
        @keyframes portfolioItem {
            from {
                opacity: 0;
                transform: translateY(40px) scale(0.95);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }
        
        .portfolio-item {
            opacity: 0;
            animation: portfolioItem 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
        
        .service-card.visible {
            opacity: 1 !important;
            transform: translateY(0) !important;
        }
    `;
    document.head.appendChild(style);
})();

// =============================================
// MOBILE HAMBURGER MENU TOGGLE
// =============================================
(function mobileMenu() {
    const hamburger = document.getElementById('hamburger');
    const navLinks = document.getElementById('navLinks');

    if (!hamburger || !navLinks) {
        console.warn('Mobile menu elements not found.');
        return;
    }

    // Toggle menu on hamburger click
    hamburger.addEventListener('click', function (e) {
        e.stopPropagation();
        navLinks.classList.toggle('open');   // CSS uses class "open"
        hamburger.classList.toggle('active'); // for the animated bars
    });

    // Close menu when a link is clicked
    navLinks.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => {
            navLinks.classList.remove('open');
            hamburger.classList.remove('active');
        });
    });

    // Close menu when clicking outside
    document.addEventListener('click', function (e) {
        if (!navLinks.contains(e.target) && !hamburger.contains(e.target)) {
            navLinks.classList.remove('open');
            hamburger.classList.remove('active');
        }
    });

    console.log('✅ Mobile menu initialized');
})();