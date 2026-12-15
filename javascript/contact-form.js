(function () {
  'use strict';

  var form = document.getElementById('contact-form');
  if (!form) {
    return;
  }

  var status = document.getElementById('contact-status');
  var submitButton = document.getElementById('contact-submit');
  var startedAt = Date.now();

  function showStatus(message, isSuccess) {
    status.textContent = message;
    status.className = 'contact-status ' + (isSuccess ? 'is-success' : 'is-error');
    status.hidden = false;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();

    var endpoint = (form.dataset.endpoint || '').trim();
    if (!endpoint) {
      showStatus('現在、フォームの準備中です。上記のメールアドレスへご連絡ください。', false);
      return;
    }

    var payload = {
      name: form.elements.name.value,
      email: form.elements.email.value,
      type: form.elements.type.value,
      message: form.elements.message.value,
      website: form.elements.website.value,
      startedAt: startedAt
    };

    submitButton.disabled = true;
    submitButton.textContent = '送信中…';
    status.hidden = true;

    fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        return response.json();
      })
      .then(function (result) {
        if (!result || !result.ok) {
          throw new Error(
            result && result.message
              ? result.message
              : '送信できませんでした。時間をおいて、もう一度お試しください。'
          );
        }

        form.reset();
        startedAt = Date.now();
        showStatus('送信しました。ありがとうございます。返信までお時間をいただく場合があります。', true);
      })
      .catch(function (error) {
        showStatus(
          error && error.message
            ? error.message
            : '送信できませんでした。時間をおいて、もう一度お試しください。',
          false
        );
      })
      .finally(function () {
        submitButton.disabled = false;
        submitButton.textContent = '送信する';
      });
  });
})();
