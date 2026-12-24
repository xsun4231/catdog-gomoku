import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import CardPage from '../../../douyin-card/opencard/src/pages/index/index'
import LandingPage from '../../../douyin-card/src/pages/index/index'
import { onNavigate, setLandingPath } from './runtime'
import './host.css'

/** 抖音信息流里兴趣卡的三档尺寸 */
const SIZES = [
  { name: '小', width: 343, height: 300 },
  { name: '中', width: 370, height: 442 },
  { name: '大', width: 398, height: 481 },
]

function Host({ title, button }: { title: string; button: string }) {
  const [size, setSize] = useState(1)
  const [visit, setVisit] = useState(0)
  const [open, setOpen] = useState(false)

  const show = (path: string) => {
    setLandingPath(path)
    setVisit((n) => n + 1)
    setOpen(true)
  }
  onNavigate(show)

  const { width, height } = SIZES[size]
  return (
    <main className="host-phone">
      <div className="host-sizes" role="group" aria-label="卡片大小">
        <span>卡片大小</span>
        {SIZES.map((s, i) => (
          <button key={s.name} type="button" aria-pressed={i === size} onClick={() => setSize(i)}>
            {s.name}
          </button>
        ))}
      </div>
      <div className="host-feed">
        <section key={size} className="host-card" style={{ maxWidth: width, height }} aria-label="兴趣卡页面">
          <CardPage />
        </section>
        <h1 className="host-title">{title}</h1>
        <button type="button" className="host-enter" onClick={() => show('pages/index/index')}>
          {button}
        </button>
      </div>
      {open ? (
        <section className="host-landing" aria-label="落地页">
          <LandingPage key={visit} />
          <button type="button" className="host-close" onClick={() => setOpen(false)}>
            返回卡片
          </button>
        </section>
      ) : null}
    </main>
  )
}

const root = document.getElementById('root')
if (root) createRoot(root).render(<Host title={root.dataset.title ?? ''} button={root.dataset.button ?? ''} />)
