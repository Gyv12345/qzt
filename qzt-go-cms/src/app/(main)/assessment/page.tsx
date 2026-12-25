'use client'

// /assessment P5 AI 测评获客钩子:CRM 健康度自测(6 题) → 提交即出评分报告(规则算分+
// LLM 个性化建议) → 报告页留资(姓名/电话/公司)写入行简线索池,顾问后续联系。
// 单页 CSR:问卷与报告同页切换;?report=<id> 直达报告(分享链接)。
// 数据经同源 /prod-api 反代(nginx 剥前缀到后端)。

import { Suspense, useEffect, useState } from 'react'
import { notFound, useSearchParams } from 'next/navigation'
import { IS_TENANT } from '@/config/ui-flags'

const DIMENSIONS = ['线索获取', '客户全景', '销售过程', '数据互通', '审批协作', '智能自动化'] as const

/** 每题 4 档选项(下标即答案值,分值 [0,2,5,8] 由后端算) */
const QUESTIONS: { dim: string; title: string; options: string[] }[] = [
  {
    dim: DIMENSIONS[0],
    title: '你们的获客线索目前如何管理?',
    options: ['散落在微信/名片/表格里', 'Excel 汇总,有人维护', '有 CRM 系统,但靠人盯着录入跟进', 'CRM + 线索池自动化分配与回收'],
  },
  {
    dim: DIMENSIONS[1],
    title: '销售能否一眼看到一个客户的完整历史(跟进/合同/回款)?',
    options: ['要问好几个人翻好几个表格', '部分信息能查到', '系统里有客户视图,但财务数据不在里面', '客户 360:跟进/合同/回款/价值分层一屏看全'],
  },
  {
    dim: DIMENSIONS[2],
    title: '你们的商机阶段有标准定义吗?',
    options: ['没有,全凭销售感觉', '有阶段划分,但推进/输单没有标准', '阶段标准化,有转化率统计', '阶段 SOP + 停滞预警 + 输单原因分析'],
  },
  {
    dim: DIMENSIONS[3],
    title: 'CRM、进销存、财务数据是打通的吗?',
    options: ['各自孤立,靠导出导入', '部分打通(如合同与回款)', '基本在一个系统里流转', '业务单据自动联动财务凭证与库存'],
  },
  {
    dim: DIMENSIONS[4],
    title: '内部的审批协作怎么走?',
    options: ['纸质/微信催办', '有 OA 审批,但和业务数据脱节', '审批在线上,能看单据摘要', '审批联动业务数据(通过自动改状态/生成单据)'],
  },
  {
    dim: DIMENSIONS[5],
    title: '有没有用上自动化或 AI 工具?',
    options: ['没有,纯人工', '用了单点工具(如机器人客服/表格自动化)', '有自动化工作流(通知/分配/提醒)', 'AI 深度接入:能对话操作业务数据、生成跟进草稿'],
  },
]

interface Report {
  id: number
  total_score: number
  level: string
  dimensions: string[]
  dimension_score: number[]
  summary: string
  suggestions: string[]
  llm_used: boolean
  contacted: boolean
}

function levelColor(level: string) {
  if (level === '标杆期') return '#d63384'
  if (level === '成熟期') return '#7950f2'
  if (level === '成长期') return '#1971c2'
  return '#e8590c'
}

function AssessmentInner() {
  const searchParams = useSearchParams()
  const reportId = searchParams.get('report')
  const [answers, setAnswers] = useState<number[]>(Array(QUESTIONS.length).fill(-1))
  const [report, setReport] = useState<Report | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  // 留资
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [company, setCompany] = useState('')
  const [contactDone, setContactDone] = useState(false)
  const [contactErr, setContactErr] = useState('')
  const [contacting, setContacting] = useState(false)

  // ?report=<id> 直达报告
  useEffect(() => {
    if (!reportId) return
    fetch(`/prod-api/marketing/public/assessment/${reportId}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.code === 0) setReport(d.data)
        else setError('报告不存在或已失效')
      })
      .catch(() => setError('加载失败,请刷新重试'))
  }, [reportId])

  const allAnswered = answers.every((a) => a >= 0)

  const onSubmit = async () => {
    if (!allAnswered) {
      setError('请完成全部 6 题后提交')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const r = await fetch('/prod-api/marketing/public/assessment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      })
      const d = await r.json()
      if (d.code === 0) {
        setReport(d.data)
        window.history.replaceState(null, '', `/assessment?report=${d.data.id}`)
      } else {
        setError(d.msg || '提交失败,请稍后重试')
      }
    } catch {
      setError('网络异常,请稍后重试')
    } finally {
      setSubmitting(false)
    }
  }

  const onContact = async () => {
    if (!name.trim() || !phone.trim()) {
      setContactErr('请填写姓名与电话')
      return
    }
    setContacting(true)
    setContactErr('')
    try {
      const r = await fetch(`/prod-api/marketing/public/assessment/${report!.id}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, company }),
      })
      const d = await r.json()
      if (d.code === 0) {
        setContactDone(true)
        setReport({ ...report!, contacted: true })
      } else {
        setContactErr(d.msg || '提交失败,请稍后重试')
      }
    } catch {
      setContactErr('网络异常,请稍后重试')
    } finally {
      setContacting(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold tracking-tight">免费 CRM 健康度自测</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">
        6 道选择题,一分钟测出贵司销售数字化水位(0-100 分),并给出可落地的改进建议。
        完全免费,无需注册。
      </p>

      {!report && (
        <div className="mt-8 space-y-7">
          {QUESTIONS.map((q, qi) => (
            <div key={q.dim} className="rounded-lg border border-neutral-200 p-5">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-400">{q.dim}</p>
              <p className="mt-1 font-medium">{qi + 1}. {q.title}</p>
              <div className="mt-3 space-y-2">
                {q.options.map((opt, oi) => (
                  <label
                    key={oi}
                    className={`flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm transition-colors ${
                      answers[qi] === oi
                        ? 'border-neutral-900 bg-neutral-100'
                        : 'border-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q${qi}`}
                      className="mt-0.5"
                      checked={answers[qi] === oi}
                      onChange={() => {
                        const next = [...answers]
                        next[qi] = oi
                        setAnswers(next)
                      }}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            onClick={onSubmit}
            disabled={submitting}
            className="w-full rounded-md bg-neutral-900 px-6 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? '正在生成报告…' : allAnswered ? '生成我的测评报告' : '还有题目未完成'}
          </button>
        </div>
      )}

      {report && (
        <div className="mt-8 space-y-6">
          <div className="rounded-lg border border-neutral-200 p-6 text-center">
            <p className="text-sm text-neutral-500">贵司 CRM 健康度总分</p>
            <p className="mt-2 text-6xl font-bold" style={{ color: levelColor(report.level) }}>
              {report.total_score}
            </p>
            <p className="mt-2 inline-block rounded-full px-4 py-1 text-sm font-medium text-white" style={{ backgroundColor: levelColor(report.level) }}>
              {report.level}
            </p>
            <div className="mx-auto mt-5 max-w-md space-y-2">
              {report.dimensions.map((dim, i) => (
                <div key={dim} className="flex items-center gap-3 text-left text-xs">
                  <span className="w-16 shrink-0 text-neutral-600">{dim}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
                    <div
                      className="h-full rounded-full bg-neutral-700"
                      style={{ width: `${(report.dimension_score[i] / 8) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-neutral-500">{report.dimension_score[i]}/8</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-neutral-200 p-6">
            <h2 className="font-semibold">诊断总评</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-700">{report.summary}</p>
            {!report.llm_used && (
              <p className="mt-2 text-xs text-neutral-400">*当前为通用建议版报告</p>
            )}
          </div>

          <div className="rounded-lg border border-neutral-200 p-6">
            <h2 className="font-semibold">改进建议</h2>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6 text-neutral-700">
              {report.suggestions.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>

          <div className="rounded-lg border border-neutral-200 p-6">
            {report.contacted || contactDone ? (
              <p className="text-sm text-neutral-700">
                ✅ 留资成功。我们已收到您的信息,会尽快安排顾问与您联系,针对性解读这份报告。
              </p>
            ) : (
              <>
                <h2 className="font-semibold">想要针对这份报告的落地建议?</h2>
                <p className="mt-1 text-sm text-neutral-600">
                  留下联系方式,顾问将结合您的测评结果,免费给出实施路径与选型建议。
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <input
                    className="rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900"
                    placeholder="姓名 *"
                    maxLength={64}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <input
                    className="rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900"
                    placeholder="电话 *"
                    maxLength={30}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  <input
                    className="rounded-md border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-900"
                    placeholder="公司(选填)"
                    maxLength={255}
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
                {contactErr && <p className="mt-2 text-sm text-red-600">{contactErr}</p>}
                <button
                  onClick={onContact}
                  disabled={contacting}
                  className="mt-4 rounded-md bg-neutral-900 px-6 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {contacting ? '提交中…' : '提交,获取免费解读'}
                </button>
              </>
            )}
          </div>

          <p className="text-center text-xs text-neutral-400">
            分享给同事:
            <span className="ml-1 font-mono">{typeof window !== 'undefined' ? `${window.location.origin}/assessment?report=${report.id}` : ''}</span>
          </p>
        </div>
      )}
    </main>
  )
}

export default function AssessmentPage() {
  // tenant(私有化)模式: 行简获客测评钩子不对外呈现
  if (IS_TENANT) notFound()
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl px-4 py-12">加载中…</main>}>
      <AssessmentInner />
    </Suspense>
  )
}
