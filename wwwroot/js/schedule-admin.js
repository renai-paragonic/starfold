// Schedule editor: live previews. Vanilla JS, no frameworks. Turned sprites
// use turnSprite from schedule-sprites.js, which loads first.

// Off-day panel form: the preview (rendered by _OffPanel.cshtml) follows the
// phrase, lettering, layout and sprite fields as they change.
document.querySelectorAll('[data-panel-form]').forEach((form) => {
    const preview = form.closest('.schedule-editor').querySelector('[data-panel-preview]');
    const phrase = preview.querySelector('.sched-phrase');

    const update = () => {
        phrase.textContent = form.elements.Phrase.value;
        phrase.className = `sched-phrase lettering-${form.elements.Lettering.value}`;
        preview.className = `sched-body sched-panel panel-${form.elements.Layout.value}`;
        form.querySelectorAll('select[data-slot]').forEach((select) => {
            const img = preview.querySelector(`img[data-slot="${select.dataset.slot}"]`);
            const src = select.value ? `/schedule/img/${select.value}` : null;
            img.hidden = !src;
            if (img.dataset.src === src) return;
            if (src) {
                img.dataset.src = src;
                img.src = src;
                turnSprite(img);
            } else {
                delete img.dataset.src;
                img.removeAttribute('src');
            }
        });
    };

    form.addEventListener('input', update);
    form.addEventListener('change', update);
});

// Week editor: each day's preview card (_StreamBody.cshtml or a copy of the
// chosen panel's template) follows its form.
document.querySelectorAll('[data-day-form]').forEach((form) => {
    const preview = form.closest('.schedule-editor').querySelector('[data-day-preview]');
    const card = preview.querySelector('[data-card]');
    const tab = preview.querySelector('[data-tab]');
    const slot = preview.querySelector('[data-panel-slot]');
    const q = (sel) => preview.querySelector(sel);
    const value = (name) => form.elements[name].value.trim();
    let panelId = form.elements.OffPanelId.value;

    const update = () => {
        const stream = form.elements.Kind.value === 'Stream';
        form.querySelectorAll('[data-kind]').forEach((el) => { el.hidden = (el.dataset.kind === 'Stream') !== stream; });
        preview.querySelectorAll('[data-kind]').forEach((el) => { el.hidden = (el.dataset.kind === 'Stream') !== stream; });
        card.className = `sched-card ${stream ? 'sched-stream' : 'sched-off'}`;
        tab.className = `sched-tab ${stream ? 'sched-tab-stream' : 'sched-tab-off'}`;

        q('[data-time]').textContent = value('StartTime') ? `${value('StartTime')} CT` : 'Time TBD';
        form.querySelectorAll('select[data-icon]').forEach((select) => {
            const img = q(`img[data-icon="${select.dataset.icon}"]`);
            img.hidden = !select.value;
            if (select.value) img.src = `/schedule/img/${select.value}`;
            else img.removeAttribute('src');
        });
        const series = q('[data-series]');
        series.textContent = value('Series');
        series.hidden = !value('Series');
        const guest = value('GuestName');
        q('[data-topic]').textContent = value('Topic');
        q('[data-guest-wrap]').hidden = !guest;
        const link = q('[data-guest]');
        link.textContent = guest;
        if (value('GuestUrl')) link.href = value('GuestUrl');
        else link.removeAttribute('href');
        q('.sched-topic').hidden = !value('Topic') && !guest;

        if (form.elements.OffPanelId.value !== panelId) {
            panelId = form.elements.OffPanelId.value;
            const template = document.querySelector(`template[data-panel-template="${panelId}"]`);
            slot.replaceChildren(template ? template.content.cloneNode(true) : Object.assign(document.createElement('div'), { className: 'sched-body sched-panel' }));
            turnSprites(slot);
        }
    };

    form.addEventListener('input', update);
    form.addEventListener('change', update);
});

// Rotation and flips for an image slot (_ImageTransformFields.cshtml): shows
// the angle and turns the preview image to match. Same order as
// ImageTransform.Css(): the flip applies first, then the rotation. A turned
// sprite is redrawn by turnSprite instead of turned with CSS. Size (panel
// sprites only) uses the scale property, which turnSprite leaves alone.
document.querySelectorAll('[data-transform-for]').forEach((group) => {
    const preview = group.closest('.schedule-editor').querySelector('.schedule-preview');
    const img = preview.querySelector(group.dataset.transformFor);
    const [rotate, flipX, flipY] = group.querySelectorAll('input');
    const output = group.querySelector('output');
    const size = group.querySelector('input[name$="Size"]');

    const update = () => {
        output.textContent = `${rotate.value}°`;
        if (size) {
            size.closest('label').querySelector('output').textContent = `${size.value}%`;
            img.style.scale = +size.value < 100 ? `${size.value}%` : '';
        }
        const parts = [];
        if (+rotate.value) parts.push(`rotate(${rotate.value}deg)`);
        if (flipX.checked || flipY.checked) parts.push(`scale(${flipX.checked ? -1 : 1}, ${flipY.checked ? -1 : 1})`);
        if (img.classList.contains('sched-sprite')) {
            img.dataset.turn = `${rotate.value} ${flipX.checked ? 1 : 0} ${flipY.checked ? 1 : 0}`;
            img.style.transform = +rotate.value ? '' : parts.join(' ');
            turnSprite(img);
            return;
        }
        img.style.transform = parts.join(' ');
    };

    group.addEventListener('input', update);
    group.addEventListener('change', update);
});
