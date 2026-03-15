import './style.css'
import { RibbonWave } from './modules/RibbonWave.js'
import { RibbedSphere } from './modules/RibbedSphere.js'

let activeAnimation = null;
const container = document.getElementById('app');
const uiLayer = document.querySelector('.ui-layer');

function init() {
    // Add event listeners for UI buttons
    document.getElementById('btn-wave').addEventListener('click', () => switchAnimation('wave'));
    document.getElementById('btn-sphere').addEventListener('click', () => switchAnimation('sphere'));

    // Start with Ribbon Wave by default
    switchAnimation('wave');
}

function switchAnimation(type) {
    if (activeAnimation) {
        activeAnimation.stop();
        activeAnimation = null;
    }

    // Clean up container safely without removing the UI overlay
    const canvasElements = container.querySelectorAll('canvas');
    canvasElements.forEach(canvas => canvas.remove());

    if (type === 'wave') {
        activeAnimation = new RibbonWave(container);
        document.getElementById('btn-wave').classList.add('active');
        document.getElementById('btn-sphere').classList.remove('active');
    } else if (type === 'sphere') {
        activeAnimation = new RibbedSphere(container);
        document.getElementById('btn-sphere').classList.add('active');
        document.getElementById('btn-wave').classList.remove('active');
    }

    if (activeAnimation) {
        activeAnimation.start();
    }
}

init();
