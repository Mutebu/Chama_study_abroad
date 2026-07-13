const fallbackData = {
  partners: [
    {
      name: 'Sabanci University',
      country: 'Turkey',
      description: 'A respected Turkish university offering BSc, MSc, and PhD pathways in a modern academic environment.',
      logo: './src/logos/unis/sabanci.png',
    },
    {
      name: 'Cyprus West University',
      country: 'Cyprus',
      description: 'A well-known private university in Cyprus offering flexible undergraduate and postgraduate study options.',
      logo: './src/logos/unis/cyprus_west_uni.png',
    },
    {
      name: 'Ozyegin University',
      country: 'Turkey',
      description: 'A modern Turkish university known for strong engineering, business, and design programmes.',
      logo: './src/logos/unis/ozyegin.png',
    },
  ],
  reviews: [
    {
      name: 'Musa Saho',
      role: 'Universitas Indonesia',
      quote: 'The guidance was clear, professional, and supportive from the very beginning. I felt confident throughout the whole process.',
      photo: './src/photos/student_photos/Musa_Saho.jpeg',
    },
    {
      name: 'Mulaye Krubally',
      role: 'Universitas Brawijaya',
      quote: 'Everything was explained step by step, and I always knew what to do next. It made the journey much easier.',
      photo: './src/photos/student_photos/Mulaye_Krubally.jpeg',
    },
    {
      name: 'Ndey Mariama Jammeh',
      role: 'Universitas Indonesia',
      quote: 'The team helped me stay organized and prepared. I really appreciated the support and encouragement.',
      photo: './src/photos/student_photos/Ndey_Mariama.jpeg',
    },
    {
      name: 'Omar Camara',
      role: 'Universitas Brawijaya',
      quote: 'I received excellent support and clear advice, which made the process feel manageable and stress-free.',
      photo: './src/photos/student_photos/Omar_Camara.jpeg',
    },
    {
      name: 'Lamin Saidyjeng',
      role: 'Universitas Indonesia',
      quote: 'The process felt smooth and well guided. I was able to move forward with confidence and clarity.',
      photo: './src/photos/student_photos/Lamin_Saidyjeng.jpeg',
    },
  ],
};

const elements = {
  universities: document.getElementById('universities-list'),
  scholarships: document.getElementById('scholarships-list'),
  visas: document.getElementById('visas-list'),
  partners: document.getElementById('partners-list'),
  reviews: document.getElementById('reviews-list'),
};

function getPartnerLogo(name) {
  const normalizedName = name?.toLowerCase() || '';

  if (normalizedName.includes('sabanci')) {
    return './src/logos/unis/sabanci.png';
  }

  if (normalizedName.includes('cyprus west')) {
    return './src/logos/unis/cyprus_west_uni.png';
  }

  if (normalizedName.includes('ozyegin')) {
    return './src/logos/unis/ozyegin.png';
  }

  return '';
}

function renderSection(container, items, type) {
  if (!container) return;

  container.innerHTML = items
    .map((item) => {

      if (type === 'partners') {
        return `
          <article class="card partner-card">
            ${item.logo ? `<img class="partner-logo" src="${item.logo}" alt="${item.name} logo" />` : ''}

            <span class="pill">Partner</span>
            <p>${item.description}</p>
            <p><strong>${item.country}</strong></p>
          </article>
        `;
      }

      if (type === 'reviews') {
        return `
          <article class="review-card">
            ${item.photo ? `<img class="review-photo" src="${item.photo}" alt="${item.name}" />` : ''}
            <div class="stars">★★★★★</div>
            <h3>${item.name}</h3>
            <p><strong>${item.role}</strong></p>
            <p>${item.quote}</p>
          </article>
        `;
      }

      return '';
    })
    .join('');
}

function loadData() {
  renderSection(elements.partners, fallbackData.partners, 'partners');
  renderSection(elements.reviews, fallbackData.reviews, 'reviews');
}

const navToggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');

if (navToggle && navLinks) {
  navToggle.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('open');
    navToggle.setAttribute('aria-expanded', String(isOpen));
  });

  navLinks.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      navLinks.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
    });
  });
}

loadData();
