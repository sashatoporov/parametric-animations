import * as THREE from 'three';
import GUI from 'lil-gui';

export class RibbedSphere {
    constructor(container) {
        this.container = container;
        this.width = window.innerWidth;
        this.height = window.innerHeight;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color('#dda2eb');

        this.camera = new THREE.PerspectiveCamera(40, this.width / this.height, 0.1, 100);
        this.camera.position.set(0, 0, 22);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setSize(this.width, this.height);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.container.appendChild(this.renderer.domElement);

        this.clock = new THREE.Clock();
        this.reqId = null;

        // Configurable Parameters
        this.params = {
            radius: 6,
            numFins: 42,
            finOverlap: 1.5,
            twistAmount: 1.6,
            
            // Bio-organic Wave Properties
            breathingSpeed: 2.0,
            breathingAmount: 0.05,
            bionicWaveAmount: 0.3,   // How deep the ripple goes into the fin
            bionicWaveFreqY: 1.5,    // How many waves from top to bottom
            bionicWaveSpeed: 4.0,    // Speed of the ripples flowing down
            bionicWaveOffset: 12.0,  // Offset between each fin to create the flowing spiral
            
            color: '#cce6ff',
            emissive: '#0a1a3a',
            roughness: 0.1,    // Smoother surface
            metalness: 0.05,
            clearcoat: 1.0,    // Very high gloss
            clearcoatRoughness: 0.0,
            
            // Jello/Metaplasma Properties
            transmission: 0.85,  // Glass-like transparency
            ior: 1.45,           // Refractive index of jello/glycerin
            thickness: 2.5,      // Volume thickness for refraction
            attenuationColor: '#7fffd4', // Color deep inside the jelly
            attenuationDistance: 4.0,    // How far light travels inside
            
            bgColor: '#dda2eb',
            keyLightIntensity: 2.0,
            fillLightIntensity: 2.5,
            fillLightColor: '#ffccff',
            rimLightIntensity: 4.0
        };

        this.instMesh = null;
        this.material = null;
        this.gui = null;
        
        // Pass these variables straight to the GPU
        this.customUniforms = { 
            uTime: { value: 0 }, 
            uBreathAmount: { value: this.params.breathingAmount }, 
            uBreathSpeed: { value: this.params.breathingSpeed },
            uWaveAmount: { value: this.params.bionicWaveAmount },
            uWaveFreqY: { value: this.params.bionicWaveFreqY },
            uWaveSpeed: { value: this.params.bionicWaveSpeed },
            uWaveOffset: { value: this.params.bionicWaveOffset }
        };

        this.mouse = new THREE.Vector2();
        this.targetRotation = new THREE.Vector2();
        
        this.initLighting();
        this.initGeometry();
        this.initGUI();

        this.onWindowResize = this.onWindowResize.bind(this);
        this.onMouseMove = this.onMouseMove.bind(this);
        window.addEventListener('resize', this.onWindowResize);
        window.addEventListener('mousemove', this.onMouseMove);
    }

    initLighting() {
        this.ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
        this.scene.add(this.ambientLight);

        this.keyLight = new THREE.DirectionalLight('#ffffff', this.params.keyLightIntensity);
        this.keyLight.position.set(5, 10, 8);
        this.scene.add(this.keyLight);

        this.fillLight = new THREE.SpotLight(this.params.fillLightColor, this.params.fillLightIntensity, 50, 0.8, 1.0, 1.0);
        this.fillLight.position.set(-5, -10, 5);
        this.scene.add(this.fillLight);

        this.rimLight = new THREE.PointLight('#ffffff', this.params.rimLightIntensity, 50);
        this.rimLight.position.set(0, 5, -10);
        this.scene.add(this.rimLight);
    }

    initGeometry() {
        if (this.instMesh) {
            this.scene.remove(this.instMesh);
            this.instMesh.geometry.dispose();
            if(!this.material) this.instMesh.material.dispose();
        }

        const finWidth = (Math.PI * 2) / this.params.numFins * this.params.finOverlap;
        const finGeometry = new THREE.SphereGeometry(this.params.radius, 64, 64, 0, finWidth);
        const posAttribute = finGeometry.attributes.position;
        const uvAttribute = finGeometry.attributes.uv;

        for (let i = 0; i < posAttribute.count; i++) {
            const v = new THREE.Vector3().fromBufferAttribute(posAttribute, i);
            const u = uvAttribute.getX(i); 
            const uvY = uvAttribute.getY(i); 
            
            const poleTaper = Math.sin(uvY * Math.PI);
            const flare = u * 1.0 * poleTaper; 
            v.normalize().multiplyScalar(this.params.radius + flare);
            
            const twistAngle = Math.cos(uvY * Math.PI) * this.params.twistAmount; 
            const x = v.x * Math.cos(twistAngle) - v.z * Math.sin(twistAngle);
            const z = v.x * Math.sin(twistAngle) + v.z * Math.cos(twistAngle);
            v.x = x;
            v.z = z;
            
            posAttribute.setXYZ(i, v.x, v.y, v.z);
        }
        finGeometry.computeVertexNormals();

        if (!this.material) {
            this.material = new THREE.MeshPhysicalMaterial({
                color: this.params.color, 
                emissive: this.params.emissive, 
                roughness: this.params.roughness,
                metalness: this.params.metalness,
                clearcoat: this.params.clearcoat,
                clearcoatRoughness: this.params.clearcoatRoughness,
                transmission: this.params.transmission,
                ior: this.params.ior,
                thickness: this.params.thickness,
                attenuationColor: new THREE.Color(this.params.attenuationColor),
                attenuationDistance: this.params.attenuationDistance,
                side: THREE.DoubleSide
            });

            this.material.onBeforeCompile = (shader) => {
                shader.uniforms.uTime = this.customUniforms.uTime;
                shader.uniforms.uBreathSpeed = this.customUniforms.uBreathSpeed;
                shader.uniforms.uBreathAmount = this.customUniforms.uBreathAmount;
                shader.uniforms.uWaveAmount = this.customUniforms.uWaveAmount;
                shader.uniforms.uWaveFreqY = this.customUniforms.uWaveFreqY;
                shader.uniforms.uWaveSpeed = this.customUniforms.uWaveSpeed;
                shader.uniforms.uWaveOffset = this.customUniforms.uWaveOffset;
                
                shader.vertexShader = `
                    uniform float uTime;
                    uniform float uBreathSpeed;
                    uniform float uBreathAmount;
                    uniform float uWaveAmount;
                    uniform float uWaveFreqY;
                    uniform float uWaveSpeed;
                    uniform float uWaveOffset;
                ` + shader.vertexShader;
                
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `
                    vec3 transformed = vec3( position );
                    float breath = sin(uTime * uBreathSpeed + transformed.y * 0.5) * uBreathAmount;
                    
                    float angle = atan(instanceMatrix[3].z, instanceMatrix[3].x);
                    float distFromCore = length(position.xz);
                    float edgeWeight = smoothstep(0.0, 7.0, distFromCore);
                    
                    float medusaWave = sin((transformed.y * uWaveFreqY) - (uTime * uWaveSpeed) + (angle * uWaveOffset));
                    float totalDisplacement = breath + (medusaWave * uWaveAmount * edgeWeight);
                    
                    transformed += normal * totalDisplacement;
                    `
                );
            };
        }

        this.instMesh = new THREE.InstancedMesh(finGeometry, this.material, this.params.numFins);
        const dummy = new THREE.Object3D();
        for(let i = 0; i < this.params.numFins; i++) {
            dummy.rotation.y = (i / this.params.numFins) * Math.PI * 2;
            dummy.updateMatrix();
            this.instMesh.setMatrixAt(i, dummy.matrix);
        }
        this.scene.add(this.instMesh);
    }

    initGUI() {
        this.gui = new GUI({ title: 'Ribbed Sphere Configuration' });

        const geomFolder = this.gui.addFolder('Geometry Sculpting');
        geomFolder.add(this.params, 'radius', 2, 12).onChange(() => this.initGeometry());
        geomFolder.add(this.params, 'numFins', 10, 100, 1).onChange(() => this.initGeometry());
        geomFolder.add(this.params, 'finOverlap', 0.5, 3.0).onChange(() => this.initGeometry());
        geomFolder.add(this.params, 'twistAmount', 0.0, 5.0).onChange(() => this.initGeometry());
        
        const matFolder = this.gui.addFolder('Material & Look');
        matFolder.addColor(this.params, 'bgColor').onChange(v => this.scene.background.set(v));
        matFolder.addColor(this.params, 'color').onChange(v => this.material.color.set(v));
        matFolder.addColor(this.params, 'emissive').onChange(v => this.material.emissive.set(v));
        matFolder.add(this.params, 'roughness', 0, 1).onChange(v => this.material.roughness = v);
        matFolder.add(this.params, 'metalness', 0, 1).onChange(v => this.material.metalness = v);
        matFolder.add(this.params, 'clearcoat', 0, 1).onChange(v => this.material.clearcoat = v);
        matFolder.add(this.params, 'clearcoatRoughness', 0, 1).onChange(v => this.material.clearcoatRoughness = v);
        
        const jellyFolder = this.gui.addFolder('Jello / Metaplasma');
        jellyFolder.add(this.params, 'transmission', 0, 1).name('Transparency').onChange(v => this.material.transmission = v);
        jellyFolder.add(this.params, 'ior', 1.0, 2.33).name('Refractive Index').onChange(v => this.material.ior = v);
        jellyFolder.add(this.params, 'thickness', 0, 10).name('Volume Thickness').onChange(v => this.material.thickness = v);
        jellyFolder.addColor(this.params, 'attenuationColor').name('Internal Tint').onChange(v => this.material.attenuationColor.set(v));
        jellyFolder.add(this.params, 'attenuationDistance', 0, 10).name('Clarity Distance').onChange(v => this.material.attenuationDistance = v);

        const lightFolder = this.gui.addFolder('Lighting');
        lightFolder.add(this.params, 'keyLightIntensity', 0, 10).onChange(v => this.keyLight.intensity = v);
        lightFolder.add(this.params, 'fillLightIntensity', 0, 10).onChange(v => this.fillLight.intensity = v);
        lightFolder.addColor(this.params, 'fillLightColor').onChange(v => this.fillLight.color.set(v));
        lightFolder.add(this.params, 'rimLightIntensity', 0, 10).onChange(v => this.rimLight.intensity = v);

        const animFolder = this.gui.addFolder('Bio-Organic Motions');
        animFolder.add(this.params, 'breathingSpeed', 0.0, 10.0).name('Core Breath Speed').onChange(v => this.customUniforms.uBreathSpeed.value = v);
        animFolder.add(this.params, 'breathingAmount', 0.0, 0.5).name('Core Breath Depth').onChange(v => this.customUniforms.uBreathAmount.value = v);
        
        animFolder.add(this.params, 'bionicWaveAmount', 0.0, 1.5).name('Medusa Ripple Depth').onChange(v => this.customUniforms.uWaveAmount.value = v);
        animFolder.add(this.params, 'bionicWaveFreqY', 0.1, 5.0).name('Ripper Frequency (Y)').onChange(v => this.customUniforms.uWaveFreqY.value = v);
        animFolder.add(this.params, 'bionicWaveSpeed', 0.0, 10.0).name('Ripple Travel Speed').onChange(v => this.customUniforms.uWaveSpeed.value = v);
        animFolder.add(this.params, 'bionicWaveOffset', 0.0, 30.0).name('Spiral Twist Phase').onChange(v => this.customUniforms.uWaveOffset.value = v);
    }

    onWindowResize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.camera.aspect = this.width / this.height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.width, this.height);
    }

    onMouseMove(event) {
        this.mouse.x = (event.clientX / this.width) * 2 - 1;
        this.mouse.y = -(event.clientY / this.height) * 2 + 1;
        this.targetRotation.x = this.mouse.y * 0.5; 
        this.targetRotation.y = this.mouse.x * 0.5; 
    }

    start() {
        this.clock.start();
        this.animate();
    }

    stop() {
        cancelAnimationFrame(this.reqId);
        if (this.gui) {
            this.gui.destroy();
            this.gui = null;
        }
        window.removeEventListener('resize', this.onWindowResize);
        window.removeEventListener('mousemove', this.onMouseMove);
        this.container.removeChild(this.renderer.domElement);
    }

    animate() {
        this.reqId = requestAnimationFrame(this.animate.bind(this));
        const dt = this.clock.getDelta();
        const time = this.clock.getElapsedTime();

        this.customUniforms.uTime.value = time;

        if (this.instMesh) {
            this.instMesh.rotation.x += (this.targetRotation.x - this.instMesh.rotation.x) * 0.05;
            this.instMesh.rotation.y += (this.targetRotation.y - this.instMesh.rotation.y) * 0.05;
            this.instMesh.rotation.z = Math.sin(time * 0.2) * 0.05;
        }

        this.renderer.render(this.scene, this.camera);
    }
}
