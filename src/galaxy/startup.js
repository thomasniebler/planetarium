import('./universe.js').catch((error) => {
  document.body.classList.add('startup-failed');
  document.getElementById('loading').remove();
  document.getElementById('startup-error').textContent = error?.name === 'RendererInitializationError'
    ? 'Planetarium could not initialize WebGL 2. Try enabling hardware acceleration or opening the page in a browser with WebGL 2 support.'
    : 'Planetarium could not start. Reload the page to try again.';
  console.error(error);
});
