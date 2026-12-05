import React, { useEffect } from 'react'
import heic2any from 'heic2any'
import './app.css'
import markup from './AppMarkup.js'
import runtimeSource from './appRuntime.js?raw'

// HEIC 解码库随包打进 bundle（QMuse 托管会搬运 public 静态资源，运行时按路径取会 404）
if (typeof window !== 'undefined') {
  window.heic2any = window.heic2any || heic2any
}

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

  return <div id="app-host" dangerouslySetInnerHTML={{ __html: markup }} />
}
