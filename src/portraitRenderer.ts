import * as THREE from 'three'

export type PortraitRenderer = {
  setHologram: (enabled: boolean) => void
  dispose: () => void
}

const vertexShader = `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = `
  uniform sampler2D uPortrait;
  uniform float uTime;
  uniform float uHologram;
  uniform vec2 uFrameSize;
  uniform vec2 uFramePixels;
  uniform float uImageAspect;
  uniform float uFrameAspect;
  varying vec2 vUv;

  void main() {
    vec2 frameUv = (vUv - 0.5) / uFrameSize + 0.5;
    if (frameUv.x < 0.0 || frameUv.x > 1.0 || frameUv.y < 0.0 || frameUv.y > 1.0) discard;

    vec2 portraitUv = frameUv;
    if (uImageAspect > uFrameAspect) {
      portraitUv.x = (frameUv.x - 0.5) * (uImageAspect / uFrameAspect) + 0.5;
    } else {
      portraitUv.y = (frameUv.y - 0.5) * (uFrameAspect / uImageAspect) + 0.5;
    }

    float scan = sin(frameUv.y * uFramePixels.y * 1.15 + uTime * 5.0) * 0.035;
    float interference = sin(frameUv.y * 44.0 - uTime * 1.6) * 0.0015 * uHologram;
    portraitUv.x += interference;

    vec4 portrait = texture2D(uPortrait, portraitUv);
    vec3 color = portrait.rgb;
    if (uHologram > 0.5) {
      float luminance = dot(color, vec3(0.299, 0.587, 0.114));
      vec3 champagne = vec3(0.91, 0.77, 0.58);
      color = mix(color, champagne * (0.32 + luminance * 0.78), 0.34);
      color += vec3(0.12, 0.075, 0.035) * scan;
      float edge = min(min(frameUv.x, 1.0 - frameUv.x), min(frameUv.y, 1.0 - frameUv.y));
      color += vec3(0.19, 0.13, 0.075) * (1.0 - smoothstep(0.0, 0.035, edge));
    }

    gl_FragColor = vec4(color, portrait.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function createPortraitRenderer(
  container: HTMLElement,
  canvas: HTMLCanvasElement,
  imageUrl: string,
  onStatus: (ready: boolean, error?: string) => void,
): PortraitRenderer {
  let disposed = false
  let animationFrame = 0
  let renderer: THREE.WebGLRenderer | undefined
  let texture: THREE.Texture | undefined
  let material: THREE.ShaderMaterial | undefined
  let resizeObserver: ResizeObserver | undefined
  let visibilityObserver: IntersectionObserver | undefined
  let isVisible = false
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  camera.position.z = 1
  const timer = new THREE.Timer()
  timer.connect(document)

  const stopRendering = () => cancelAnimationFrame(animationFrame)

  const renderFrame = () => {
    if (disposed || !renderer || !material || !isVisible) return
    timer.update()
    material.uniforms.uTime.value = timer.getElapsed()
    renderer.render(scene, camera)
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animationFrame = requestAnimationFrame(renderFrame)
    }
  }

  const startRendering = () => {
    if (disposed || !renderer || !material || !isVisible || document.hidden) return
    stopRendering()
    timer.reset()
    renderFrame()
  }

  const syncVisibility = () => {
    if (document.hidden || !isVisible) stopRendering()
    else startRendering()
  }

  const resize = () => {
    if (!renderer || !material) return
    const { width, height } = container.getBoundingClientRect()
    if (!width || !height) return

    renderer.setSize(width, height, false)
    const frameWidth = Math.min(width * 0.58, 520)
    const frameHeight = Math.min(height * 0.76, 760)
    material.uniforms.uFrameSize.value.set(frameWidth / width, frameHeight / height)
    material.uniforms.uFramePixels.value.set(frameWidth, frameHeight)
    material.uniforms.uFrameAspect.value = frameWidth / frameHeight
    startRendering()
  }

  const handleContextLost = (event: Event) => {
    event.preventDefault()
    stopRendering()
    onStatus(false, 'The portrait renderer paused. Your photo preview is still available.')
  }

  const handleContextRestored = () => {
    if (!disposed && material?.uniforms.uPortrait.value) {
      onStatus(true)
      syncVisibility()
    }
  }

  const dispose = () => {
    disposed = true
    stopRendering()
    timer.dispose()
    resizeObserver?.disconnect()
    visibilityObserver?.disconnect()
    document.removeEventListener('visibilitychange', syncVisibility)
    canvas.removeEventListener('webglcontextlost', handleContextLost)
    canvas.removeEventListener('webglcontextrestored', handleContextRestored)
    texture?.dispose()
    material?.dispose()
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose()
    })
    renderer?.dispose()
    renderer?.forceContextLoss()
  }

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setClearColor(0x000000, 0)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping

    material = new THREE.ShaderMaterial({
      uniforms: {
        uPortrait: { value: null },
        uTime: { value: 0 },
        uHologram: { value: 1 },
        uFrameSize: { value: new THREE.Vector2(0, 0) },
        uFramePixels: { value: new THREE.Vector2(1, 1) },
        uImageAspect: { value: 1 },
        uFrameAspect: { value: 1 },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material))
    resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(container)
    visibilityObserver = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting
      syncVisibility()
    })
    visibilityObserver.observe(container)
    canvas.addEventListener('webglcontextlost', handleContextLost)
    canvas.addEventListener('webglcontextrestored', handleContextRestored)
    document.addEventListener('visibilitychange', syncVisibility)

    texture = new THREE.TextureLoader().setCrossOrigin('anonymous').load(
      imageUrl,
      (loadedTexture) => {
        if (disposed || !material) return
        const image = loadedTexture.image as HTMLImageElement
        loadedTexture.colorSpace = THREE.SRGBColorSpace
        loadedTexture.minFilter = THREE.LinearFilter
        loadedTexture.magFilter = THREE.LinearFilter
        loadedTexture.generateMipmaps = false
        material.uniforms.uPortrait.value = loadedTexture
        material.uniforms.uImageAspect.value = image.naturalWidth / image.naturalHeight
        resize()
        onStatus(true)
        syncVisibility()
      },
      undefined,
      () => {
        if (!disposed) onStatus(false, 'The portrait could not be loaded into the renderer. Your photo preview is still available.')
      },
    )
    texture.colorSpace = THREE.SRGBColorSpace
  } catch {
    dispose()
    onStatus(false, 'WebGL is unavailable. Your photo preview is still available.')
  }

  return {
    setHologram: (enabled) => {
      if (material) material.uniforms.uHologram.value = enabled ? 1 : 0
    },
    dispose,
  }
}
