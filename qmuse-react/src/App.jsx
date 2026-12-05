import React, { useEffect } from 'react'
import heic2any from 'heic2any'
import './app.css'
import markup from './AppMarkup.js'
import runtimeSource from './appRuntime.js?raw'
import coverUrl from './assets/cover.jpg'
import { DEMO_PHOTOS } from './demoPhotos.js'

// HEIC 解码库随包打进 bundle（QMuse 托管会搬运 public 静态资源，运行时按路径取会 404）
if (typeof window !== 'undefined') {
  window.heic2any = window.heic2any || heic2any
  // 示例照片用内联 data URL：走 CDN 的图片会污染 canvas，海报导出会直接失败
  window.__DEMO_PHOTOS = DEMO_PHOTOS
}

// 首屏封面图同样不能留成 public 里的绝对路径（QMuse 发布后 /cover.jpg 会 404），
// 交给打包器处理成带指纹的静态资源，再回填到 markup 里，其余结构不动。
const html = markup.replace('src="/cover.jpg"', `src="${coverUrl}"`)

let installed = false

export default function App() {
  useEffect(() => {
    if (installed) return
    installed = true
    document.body.setAttribute('data-theme', 'warm')
    const s = document.createElement('script')
    s.setAttribute('data-app-runtime', '1')
    s.textContent = runtimeSource
    document.body.appendChild(s)
  }, [])

  return <div id="app-host" dangerouslySetInnerHTML={{ __html: html }} />
}
