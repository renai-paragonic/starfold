// Global variables for easter egg tracking
window.totalClicks = 0;
window.clickedTalmies = new Set();
window.alertShown = false;

document.addEventListener('DOMContentLoaded', () => {
    // Accordion functionality
    const accordionItems = document.querySelectorAll('.accordion-item');
    
    accordionItems.forEach(item => {
        const header = item.querySelector('.accordion-header');
        
        header.addEventListener('click', () => {
            const currentlyActive = document.querySelector('.accordion-item.active');
            
            if (currentlyActive && currentlyActive !== item) {
                currentlyActive.classList.remove('active');
            }
            
            item.classList.toggle('active');
        });
    });
    // Profile image press handling
    const profileContainer = document.querySelector('.profile-image-container');
    let timeoutId = null;

    // Block transition between Renai and holy Renai. Each image is masked to a
    // grid of blocks (an SVG mask); the pattern's order decides which blocks
    // show the holy image, and each frame swaps a few more of them. While
    // they swap, site.css adds a jitter and ends with a holy flash.
    const profileDefault = profileContainer.querySelector('.profile-default');
    const profilePress = profileContainer.querySelector('.profile-press');
    const range = n => [...Array(n).keys()];
    const interlacePass = r => r % 8 === 0 ? 0 : r % 8 === 4 ? 1 : r % 4 === 2 ? 2 : 3;
    const PATTERNS = {
        // A PowerPoint 97 "checkerboard across", left to right. In use.
        checker: { cols: 8, rows: 10, order: () => range(80).sort((a, b) => (a % 8) * 2 + Math.floor(a / 8) % 2 - ((b % 8) * 2 + Math.floor(b / 8) % 2)) },
        // Rows in an interlaced GIF's loading order (every 8th row, then every
        // 4th, ...). Kept as an alternative: swap it in below.
        interlace: { cols: 1, rows: 48, order: () => range(48).sort((a, b) => interlacePass(a) - interlacePass(b) || a - b) },
    };
    const pattern = PATTERNS.checker;
    const COLS = pattern.cols, ROWS = pattern.rows, CELLS = COLS * ROWS;
    const FRAMES = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 8;
    const order = pattern.order();
    let holyCells = 0;
    let hovering = false;
    let dissolveTimer = null;

    function blockMask(cells) {
        if (cells.length === CELLS) return 'none'; // no seams when whole
        const rects = cells.map(i => `<rect x='${i % COLS}' y='${Math.floor(i / COLS)}' width='1' height='1'/>`).join('');
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${COLS} ${ROWS}' preserveAspectRatio='none' shape-rendering='crispEdges'>${rects}</svg>`;
        return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    }

    function paintDissolve() {
        profilePress.style.webkitMaskImage = profilePress.style.maskImage = blockMask(order.slice(0, holyCells));
        profileDefault.style.webkitMaskImage = profileDefault.style.maskImage = blockMask(order.slice(holyCells));
    }

    // Holy while hovered or pressed; dissolve toward whichever applies.
    function updateHoly() {
        const target = hovering || profileContainer.classList.contains('pressed') ? CELLS : 0;
        clearInterval(dissolveTimer);
        if (holyCells === target) {
            profileContainer.classList.remove('dissolving');
            return;
        }
        profileContainer.classList.add('dissolving');
        const step = Math.ceil(CELLS / FRAMES);
        dissolveTimer = setInterval(() => {
            holyCells = target > holyCells ? Math.min(target, holyCells + step) : Math.max(target, holyCells - step);
            paintDissolve();
            if (holyCells === target) {
                clearInterval(dissolveTimer);
                profileContainer.classList.remove('dissolving');
            }
        }, 45);
    }

    paintDissolve();
    profileContainer.classList.add('dissolve-ready');
    profileContainer.addEventListener('mouseenter', () => { hovering = true; updateHoly(); });
    profileContainer.addEventListener('mouseleave', () => { hovering = false; updateHoly(); });

    function handleProfilePress() {
        // Clear any existing timeout
        if (timeoutId) {
            clearTimeout(timeoutId);
        }

        // Add the pressed class
        profileContainer.classList.add('pressed');
        updateHoly();

        // Set timeout to remove the pressed class after 2.5 seconds
        timeoutId = setTimeout(() => {
            profileContainer.classList.remove('pressed');
            timeoutId = null;
            updateHoly();
        }, 2500);
    }

    // Add event listeners for both click and touch
    profileContainer.addEventListener('mousedown', handleProfilePress);
    profileContainer.addEventListener('touchstart', (e) => {
        e.preventDefault(); // Prevent default touch behavior
        handleProfilePress();
    });

    // Talmy image jumping animation and easter egg tracking
    document.querySelectorAll('.talmy-image').forEach(img => {
        const handleTalmyClick = function(e) {
            // Prevent any default behavior
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }

            if (!this.classList.contains('jumping')) {
                this.classList.add('jumping');
                setTimeout(() => {
                    this.classList.remove('jumping');
                }, 800); // Match the animation duration

                // Easter egg tracking
                window.totalClicks++;
                window.clickedTalmies.add(this.classList.contains('talmy-left') ? 'left' : 'right');
                
                console.log('Click registered:', {
                    totalClicks: window.totalClicks,
                    clickedTalmies: Array.from(window.clickedTalmies),
                    isTouch: e && e.type.includes('touch')
                });

                // Check if easter egg conditions are met and alert hasn't been shown yet
                if (!window.alertShown && window.totalClicks >= 10 && window.clickedTalmies.size === 2) {
                    alert("You have unbound the sheep. What chaos you have wrought. You've played your stupid game. Email me at renaiparagonic@gmail.com or DM me on a shared platform for your stupid prize.");
                    window.alertShown = true;
                    
                    // Create and show the Talmy Overdrive container
                    const overdrive = document.createElement('div');
                    overdrive.className = 'talmy-overdrive';
                    
                    const gif = document.createElement('img');
                    gif.src = '/images/Talmy Overdrive.gif';
                    gif.alt = 'Talmy Overdrive';
                    
                    overdrive.appendChild(gif);
                    document.body.appendChild(overdrive);
                    
                    // Remove all other content
                    const content = document.querySelector('.content');
                    const desktopLayout = document.querySelector('.desktop-layout');
                    if (content) content.style.display = 'none';
                    if (desktopLayout) desktopLayout.style.display = 'none';
                }
            }
        };

        // Mouse events
        img.addEventListener('mousedown', handleTalmyClick);
        
        // Touch events for mobile - add multiple touch event listeners
        img.addEventListener('touchstart', function(e) {
            handleTalmyClick.call(this, e);
        }, { passive: false });
        
        // Prevent any unwanted touch behaviors
        img.addEventListener('touchend', function(e) {
            e.preventDefault();
        }, { passive: false });
        
        img.addEventListener('touchmove', function(e) {
            e.preventDefault();
        }, { passive: false });
    });
});

// Schedule cards: under each Central start time, the same moment in the
// visitor's own time (the <time> carries the UTC instant).
document.querySelectorAll('[data-local]').forEach(function(line) {
    const time = line.closest('.sched-body').querySelector('time[datetime]');
    if (!time || !time.getAttribute('datetime')) return;
    const local = new Date(time.getAttribute('datetime')).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    line.textContent = local + ' your time';
    line.hidden = false;
});
