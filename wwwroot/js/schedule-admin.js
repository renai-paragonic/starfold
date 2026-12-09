// Schedule editor: live previews. Vanilla JS, no frameworks.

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
            img.hidden = !select.value;
            if (select.value) img.src = `/schedule/img/${select.value}`;
            else img.removeAttribute('src');
        });
    };

    form.addEventListener('input', update);
    form.addEventListener('change', update);
});
