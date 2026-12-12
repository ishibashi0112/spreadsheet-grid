import { useState } from 'react'
import type { GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'

// AI は呼ばず、道具を手で呼んで結果を見るテストのパネル
export function AgentPanel({ tools }: { tools: GridAgentTools }) {
  const [name, setName] = useState(tools.definitions[0]?.name ?? '')
  const [input, setInput] = useState('{}')
  const [output, setOutput] = useState('')
  const run = async () => {
    const result = await tools.execute(name, input)
    setOutput(JSON.stringify(result, null, 2))
  }
  return (
    <aside className="side">
      <h2>AI の道具(手で呼ぶ)</h2>
      <select value={name} onChange={(e) => setName(e.target.value)}>
        {tools.definitions.map((d) => (
          <option key={d.name} value={d.name}>
            {d.name}
          </option>
        ))}
      </select>
      <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} />
      <button onClick={run}>呼ぶ</button>
      <pre data-testid="agent-output">{output}</pre>
    </aside>
  )
}
