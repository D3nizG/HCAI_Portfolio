document.getElementById('contact-form').addEventListener('submit', async (event) => {
  event.preventDefault();

  const formData = {
    name: document.getElementById('name').value,
    email: document.getElementById('email').value,
    message: document.getElementById('message').value
  };

  try {
    const response = await fetch('/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    const data = await response.json();
    document.getElementById('confirmation-message').textContent = data.confirmation;
    console.log(data);
  } catch (error) {
    document.getElementById('confirmation-message').textContent =
      'There was an error sending your message.';
    console.error(error);
  }
});
