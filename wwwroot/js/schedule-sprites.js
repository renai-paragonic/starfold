// Turned off-day panel sprites. A CSS rotate() doesn't change an image's
// layout box, so a tall sprite turned sideways keeps its tall box and the
// panel's size caps shrink it to fit that box. This draws each turned sprite
// onto a canvas as it looks (flipped, then rotated, as ImageTransform.Css()
// does), so the caps size it by its turned shape. Without JS, the CSS
// transform from _OffPanel.cshtml still turns it, in its old box.
// Vanilla JS, no frameworks.

const SPRITE_MAX = 600; // px: the drawn copy's longer side, 2x the largest display

// data-turn is "rotate flipX flipY" (degrees, 1/0); data-src is the image's
// own URL, kept while src holds the drawn copy.
function turnSprite(img) {
    const src = img.dataset.src || img.getAttribute('src');
    if (!src || src.startsWith('data:')) return;
    img.dataset.src = src;
    const turn = img.dataset.turn || '0 0 0';
    const [rotate, flipX, flipY] = turn.split(' ').map(Number);
    if (!rotate) {
        if (img.getAttribute('src') !== src) img.src = src;
        return;
    }
    const source = new Image();
    source.onload = () => {
        if (img.dataset.src !== src || img.dataset.turn !== turn) return; // changed while loading
        const scale = Math.min(1, SPRITE_MAX / Math.max(source.naturalWidth, source.naturalHeight));
        const w = source.naturalWidth * scale;
        const h = source.naturalHeight * scale;
        const angle = rotate * Math.PI / 180;
        const cos = Math.abs(Math.cos(angle));
        const sin = Math.abs(Math.sin(angle));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * cos + h * sin);
        canvas.height = Math.round(w * sin + h * cos);
        const ctx = canvas.getContext('2d');
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(angle);
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.drawImage(source, -w / 2, -h / 2, w, h);
        img.style.transform = '';
        img.src = canvas.toDataURL();
    };
    source.src = src;
}

function turnSprites(root) {
    root.querySelectorAll('img.sched-sprite[data-turn]').forEach(turnSprite);
}

turnSprites(document);
