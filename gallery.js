const viewer = document.querySelector('#viewer');
const expandedImage = viewer.querySelector('img');
const caption = viewer.querySelector('p');

document.querySelectorAll('.zoom').forEach(link => {
  link.addEventListener('click', event => {
    event.preventDefault();
    expandedImage.src = link.href;
    expandedImage.alt = link.querySelector('img').alt;
    caption.textContent = link.dataset.caption;
    viewer.showModal();
  });
});

viewer.querySelector('.close').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => {
  if (event.target !== viewer) return;
  const bounds = viewer.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) viewer.close();
});
