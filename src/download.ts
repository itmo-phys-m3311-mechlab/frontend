export type Reading = {
  sensor: string
  time: number
  position: number
  timeText: string
  positionText: string
}

export function downloadCsv(name: string, headers: readonly string[], rows: readonly Reading[], ru: boolean) {
  const separator = ru ? ';' : ','
  const quote = (text: string) => `"${text.replaceAll('"', '""')}"`
  const lines = [headers.map(quote).join(separator)]
  for (const { sensor, timeText, positionText } of rows) {
    lines.push([quote(sensor), timeText, positionText].join(separator))
  }

  const file = new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `${name}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export async function downloadXlsx(name: string, headers: readonly string[], rows: readonly Reading[]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const data = [
    headers.map(value => ({ value, fontWeight: 'bold' as const })),
    ...rows.map(({ sensor, time, position }) => [sensor, { value: time, format: '0.00####' }, position]),
  ]
  const columns = headers.map(header => ({ width: header.length + 5 }))
  await writeExcelFile(data, { columns }).toFile(`${name}.xlsx`)
}
