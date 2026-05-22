document.addEventListener('DOMContentLoaded', function() {
    const navToggle = document.querySelector('.nav-toggle');
    const navLinks = document.querySelector('.nav-links');
    const navItems = document.querySelectorAll('.nav-links a');

    // Toggle menu visibility and animate button
    navToggle.addEventListener('click', function() {
        navLinks.classList.toggle('mobile-active');
        navToggle.classList.toggle('active');
        animateToggleButton(navToggle);
    });

    // Close menu when a link is clicked
    navItems.forEach(item => {
        item.addEventListener('click', function() {
            navLinks.classList.remove('mobile-active');
            navToggle.classList.remove('active');
            resetToggleButton(navToggle);
        });
    });

    // Animate toggle button transformation between hamburger and X
    function animateToggleButton(button) {
        if (button.classList.contains('active')) {
            button.style.transform = 'rotate(90deg)';
            button.innerHTML = '✕';
        } else {
            button.style.transform = 'rotate(0deg)';
            button.innerHTML = '☰';
        }
    }

    // Reset toggle button to hamburger
    function resetToggleButton(button) {
        button.style.transform = 'rotate(0deg)';
        button.innerHTML = '☰';
    }

    // Get Started button functionality
    const getStartedBtn = document.querySelector('.hero-content button');
    if (getStartedBtn) {
        getStartedBtn.addEventListener('click', function() {
            document.getElementById('instructions').scrollIntoView({ behavior: 'smooth' });
        });
    }

    // Login and Sign Up button animations
    const loginBtn = document.querySelector('.btn-login');
    const signupBtn = document.querySelector('.btn-signup');
    const profileIcon = document.querySelector('.profile-icon');

    if (loginBtn) {
        loginBtn.addEventListener('click', function(e) {
            createClickAnimation(e);
        });
    }

    if (signupBtn) {
        signupBtn.addEventListener('click', function(e) {
            createClickAnimation(e);
        });
    }

    if (profileIcon) {
        profileIcon.addEventListener('click', function(e) {
            createClickAnimation(e);
        });
    }

    // Create ripple animation on click
    function createClickAnimation(e) {
        const button = e.target;
        const ripple = document.createElement('span');
        const rect = button.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height);
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top - size / 2;

        ripple.style.width = ripple.style.height = size + 'px';
        ripple.style.left = x + 'px';
        ripple.style.top = y + 'px';
        ripple.classList.add('ripple');

        button.appendChild(ripple);

        setTimeout(() => ripple.remove(), 600);
    }
});