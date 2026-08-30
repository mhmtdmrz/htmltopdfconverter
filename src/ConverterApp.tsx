import { useRef, useState } from 'react'
import {
  FilePdfOutlined,
  FileTextOutlined,
  CloudUploadOutlined,
  DownloadOutlined,
  ClearOutlined,
  ExperimentOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  App as AntdApp,
  Button,
  Card,
  Col,
  Divider,
  Empty,
  Form,
  Input,
  InputNumber,
  Layout,
  List,
  Progress,
  Radio,
  Row,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  Upload,
  Flex,
} from 'antd'
import type { UploadProps } from 'antd'
import type { HtmlDocumentItem, PdfSettings } from './types'
import { convertHtmlToPdf, downloadBlob } from './utils/htmlToPdf'
import { HtmlPreview } from './HtmlPreview'
import { suggestPdfFileName, uniquePdfFileName } from './utils/invoiceMeta'

const { Header, Content } = Layout
const { Title, Text } = Typography

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function createDocument(html: string, sourceName: string, existingNames: string[]): HtmlDocumentItem {
  return {
    id: crypto.randomUUID(),
    sourceName,
    html,
    fileName: uniquePdfFileName(suggestPdfFileName(html, sourceName), existingNames),
  }
}

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error(`${file.name} okunamadı`))
    reader.readAsText(file, 'UTF-8')
  })
}

function withPdfExtension(name: string): string {
  return name.endsWith('.pdf') ? name : `${name}.pdf`
}

export function ConverterApp() {
  const { message } = AntdApp.useApp()
  const [documents, setDocuments] = useState<HtmlDocumentItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pasteHtml, setPasteHtml] = useState('')
  const [converting, setConverting] = useState(false)
  const [progress, setProgress] = useState({ current: 0, total: 0 })
  const [loadingSample, setLoadingSample] = useState(false)
  const processedBatch = useRef<string | null>(null)
  const [settings, setSettings] = useState<Omit<PdfSettings, 'fileName'>>({
    format: 'a4',
    orientation: 'portrait',
    marginMm: 8,
    scale: 2,
  })

  const selected = documents.find((doc) => doc.id === selectedId) ?? documents[0] ?? null

  const addDocuments = (items: HtmlDocumentItem[]) => {
    if (items.length === 0) {
      return
    }
    setDocuments((prev) => [...prev, ...items])
    setSelectedId(items[0].id)
  }

  const uploadProps: UploadProps = {
    accept: '.html,.htm,text/html',
    multiple: true,
    showUploadList: false,
    beforeUpload: (_file, fileList) => {
      const batchKey = fileList.map((item) => item.uid).join('|')
      if (processedBatch.current === batchKey) {
        return false
      }
      processedBatch.current = batchKey

      const htmlFiles = fileList.filter(
        (item) => item.type === 'text/html' || /\.html?$/i.test(item.name),
      )

      if (htmlFiles.length === 0) {
        message.error('Lütfen .html veya .htm dosyaları seçin')
        return false
      }

      if (htmlFiles.length !== fileList.length) {
        message.warning('HTML olmayan dosyalar atlandı')
      }

      void (async () => {
        try {
          const existingNames = documents.map((doc) => doc.fileName)
          const loaded: HtmlDocumentItem[] = []
          for (const file of htmlFiles) {
            const html = await readFileAsText(file as File)
            const names = [...existingNames, ...loaded.map((doc) => doc.fileName)]
            loaded.push(createDocument(html, file.name, names))
          }
          addDocuments(loaded)
          message.success(
            loaded.length === 1
              ? `${loaded[0].sourceName} yüklendi`
              : `${loaded.length} HTML dosyası yüklendi`,
          )
        } catch (error) {
          message.error(
            error instanceof Error ? error.message : 'Dosyalar okunamadı',
          )
        }
      })()

      return false
    },
  }

  const handleConvert = async () => {
    if (documents.length === 0) {
      message.warning('Önce HTML dosyası yükleyin')
      return
    }

    const missingName = documents.find((doc) => !doc.fileName.trim())
    if (missingName) {
      setSelectedId(missingName.id)
      message.warning('Tüm belgeler için PDF dosya adı girin')
      return
    }

    setConverting(true)
    setProgress({ current: 0, total: documents.length })
    setDocuments((prev) =>
      prev.map((doc) => ({ ...doc, status: 'idle', errorMessage: undefined })),
    )

    const blobs: { fileName: string; blob: Blob }[] = []
    const skipped: { sourceName: string; reason: string }[] = []
    const usedNames: string[] = []

    try {
      for (const [index, doc] of documents.entries()) {
        setProgress({ current: index, total: documents.length })
        setSelectedId(doc.id)
        setDocuments((prev) =>
          prev.map((item) =>
            item.id === doc.id ? { ...item, status: 'converting' } : item,
          ),
        )

        try {
          const fileName = uniquePdfFileName(doc.fileName, usedNames)
          usedNames.push(fileName)
          const blob = await convertHtmlToPdf(doc.html, {
            ...settings,
            fileName,
          })
          blobs.push({ fileName: withPdfExtension(fileName), blob })
          setDocuments((prev) =>
            prev.map((item) =>
              item.id === doc.id
                ? { ...item, status: 'done', errorMessage: undefined }
                : item,
            ),
          )
        } catch (error) {
          console.error(error)
          const reason =
            error instanceof Error ? error.message : 'PDF oluşturulamadı'
          skipped.push({ sourceName: doc.sourceName, reason })
          setDocuments((prev) =>
            prev.map((item) =>
              item.id === doc.id
                ? { ...item, status: 'error', errorMessage: reason }
                : item,
            ),
          )
        }

        setProgress({ current: index + 1, total: documents.length })
      }

      if (blobs.length === 0) {
        message.error(
          skipped.length === 1
            ? `PDF oluşturulamadı: ${skipped[0].reason}`
            : 'Hiçbir dosya PDF’e dönüştürülemedi',
        )
        return
      }

      if (blobs.length === 1) {
        downloadBlob(blobs[0].blob, blobs[0].fileName)
      } else {
        const JSZip = (await import('jszip')).default
        const zip = new JSZip()
        for (const item of blobs) {
          zip.file(item.fileName, item.blob)
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' })
        downloadBlob(zipBlob, 'html-pdf.zip')
      }

      if (skipped.length === 0) {
        message.success(
          blobs.length === 1
            ? 'PDF indirildi'
            : `${blobs.length} PDF zip olarak indirildi`,
        )
      } else {
        message.warning(
          `${blobs.length} PDF indirildi, ${skipped.length} dosya atlandı: ${skipped
            .map((item) => item.sourceName)
            .join(', ')}`,
        )
      }
    } finally {
      setConverting(false)
      setProgress({ current: 0, total: 0 })
    }
  }

  return (
    <Layout className="app-shell">
      <Header className="app-header">
        <Flex align="center" gap={12}>
          <img
            src="/logo.png"
            alt="HTML’den PDF’e dönüştürücü logosu"
            className="app-logo"
            width={44}
            height={44}
          />
          <div>
            <Title level={4} className="header-title">
              HTML → PDF
            </Title>
            <Text className="header-subtitle">
              Bir veya birden fazla HTML dosyasını tarayıcıda PDF’e dönüştürün
            </Text>
          </div>
        </Flex>
      </Header>

      <Content className="app-content">
        <Row gutter={[20, 20]}>
          <Col xs={24} xl={10}>
            <Card className="panel-card">
              <Tabs
                items={[
                  {
                    key: 'upload',
                    label: (
                      <span>
                        <CloudUploadOutlined /> Dosya yükle
                      </span>
                    ),
                    children: (
                      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
                        <Upload.Dragger {...uploadProps} className="html-dragger">
                          <p className="ant-upload-drag-icon">
                            <FileTextOutlined />
                          </p>
                          <p className="ant-upload-text">
                            HTML dosyalarını sürükleyin veya seçin
                          </p>
                          <p className="ant-upload-hint">
                            Birden fazla .html / .htm dosyası aynı anda yüklenebilir
                          </p>
                        </Upload.Dragger>
                        <Flex gap={8} wrap>
                          <Button
                            icon={<ExperimentOutlined />}
                            loading={loadingSample}
                            onClick={() => {
                              void (async () => {
                                setLoadingSample(true)
                                try {
                                  const response = await fetch(
                                    '/ornek-earsiv-fatura.html',
                                  )
                                  if (!response.ok) {
                                    throw new Error('Örnek dosya yüklenemedi')
                                  }
                                  const content = await response.text()
                                  addDocuments([
                                    createDocument(
                                      content,
                                      'ornek-earsiv-fatura.html',
                                      documents.map((doc) => doc.fileName),
                                    ),
                                  ])
                                  message.info('Örnek e-Arşiv fatura eklendi')
                                } catch (error) {
                                  message.error(
                                    error instanceof Error
                                      ? error.message
                                      : 'Örnek yüklenemedi',
                                  )
                                } finally {
                                  setLoadingSample(false)
                                }
                              })()
                            }}
                          >
                            Örnek HTML
                          </Button>
                          <Button
                            icon={<ClearOutlined />}
                            disabled={documents.length === 0}
                            onClick={() => {
                              setDocuments([])
                              setSelectedId(null)
                            }}
                          >
                            Tümünü temizle
                          </Button>
                        </Flex>
                      </Space>
                    ),
                  },
                  {
                    key: 'paste',
                    label: (
                      <span>
                        <FileTextOutlined /> HTML yapıştır
                      </span>
                    ),
                    children: (
                      <Space orientation="vertical" size="middle" style={{ width: '100%' }}>
                        <Input.TextArea
                          value={pasteHtml}
                          onChange={(event) => setPasteHtml(event.target.value)}
                          placeholder="HTML kodunu buraya yapıştırın…"
                          autoSize={{ minRows: 12, maxRows: 18 }}
                          spellCheck={false}
                          className="html-editor"
                        />
                        <Button
                          icon={<PlusOutlined />}
                          disabled={!pasteHtml.trim()}
                          onClick={() => {
                            addDocuments([
                              createDocument(
                                pasteHtml,
                                'Yapistirilan HTML',
                                documents.map((doc) => doc.fileName),
                              ),
                            ])
                            setPasteHtml('')
                            message.success('HTML listeye eklendi')
                          }}
                        >
                          Listeye ekle
                        </Button>
                      </Space>
                    ),
                  },
                ]}
              />

              {documents.length > 0 ? (
                <List
                  className="document-list"
                  size="small"
                  header={
                    <Text type="secondary">
                      {documents.length} belge — önizlemek için seçin
                    </Text>
                  }
                  dataSource={documents}
                  renderItem={(item) => (
                    <List.Item
                      className={
                        item.id === selected?.id ? 'doc-item doc-item-active' : 'doc-item'
                      }
                      onClick={() => setSelectedId(item.id)}
                      actions={[
                        <Button
                          key="remove"
                          type="text"
                          size="small"
                          icon={<DeleteOutlined />}
                          onClick={(event) => {
                            event.stopPropagation()
                            const next = documents.filter((doc) => doc.id !== item.id)
                            setDocuments(next)
                            if (selectedId === item.id) {
                              setSelectedId(next[0]?.id ?? null)
                            }
                          }}
                        />,
                      ]}
                    >
                      <List.Item.Meta
                        avatar={<FilePdfOutlined />}
                        title={
                          <Flex align="center" gap={8} wrap>
                            <span>{`${item.fileName}.pdf`}</span>
                            {item.status === 'converting' ? (
                              <Tag color="processing">Dönüştürülüyor</Tag>
                            ) : null}
                            {item.status === 'done' ? (
                              <Tag color="success">Tamam</Tag>
                            ) : null}
                            {item.status === 'error' ? (
                              <Tag color="error">Atlandı</Tag>
                            ) : null}
                          </Flex>
                        }
                        description={
                          item.status === 'error' && item.errorMessage
                            ? `${item.sourceName} · ${item.errorMessage}`
                            : `${item.sourceName} · ${formatBytes(new Blob([item.html]).size)}`
                        }
                      />
                    </List.Item>
                  )}
                />
              ) : null}

              <Divider />

              <Title level={5}>PDF ayarları</Title>
              <Form layout="vertical" requiredMark={false}>
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item label="Kağıt boyutu">
                      <Select
                        value={settings.format}
                        onChange={(format) =>
                          setSettings((prev) => ({ ...prev, format }))
                        }
                        options={[
                          { value: 'a4', label: 'A4' },
                          { value: 'a3', label: 'A3' },
                          { value: 'letter', label: 'Letter' },
                          { value: 'legal', label: 'Legal' },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Yön">
                      <Radio.Group
                        value={settings.orientation}
                        onChange={(event) =>
                          setSettings((prev) => ({
                            ...prev,
                            orientation: event.target.value,
                          }))
                        }
                        optionType="button"
                        buttonStyle="solid"
                        block
                        options={[
                          { value: 'portrait', label: 'Dikey' },
                          { value: 'landscape', label: 'Yatay' },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Kenar boşluğu (mm)" extra="0 = sayfaya tam sığdır">
                      <InputNumber
                        min={0}
                        max={30}
                        value={settings.marginMm}
                        onChange={(value) =>
                          setSettings((prev) => ({
                            ...prev,
                            marginMm: value ?? 0,
                          }))
                        }
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Kalite (ölçek)">
                      <Select
                        value={settings.scale}
                        onChange={(scale) =>
                          setSettings((prev) => ({ ...prev, scale }))
                        }
                        options={[
                          { value: 1, label: 'Hızlı (1x)' },
                          { value: 2, label: 'Standart (2x)' },
                          { value: 3, label: 'Yüksek (3x)' },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col span={24}>
                    <Form.Item label="Seçili belgenin dosya adı">
                      <Input
                        value={selected?.fileName ?? ''}
                        disabled={!selected}
                        onChange={(event) => {
                          const value = event.target.value
                          if (!selected) {
                            return
                          }
                          setDocuments((prev) =>
                            prev.map((doc) =>
                              doc.id === selected.id ? { ...doc, fileName: value } : doc,
                            ),
                          )
                        }}
                        suffix=".pdf"
                        placeholder="belge"
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Form>

              {converting && progress.total > 0 ? (
                <Progress
                  percent={Math.round((progress.current / progress.total) * 100)}
                  format={() => `${progress.current} / ${progress.total}`}
                />
              ) : null}

              <Button
                type="primary"
                size="large"
                block
                icon={<DownloadOutlined />}
                loading={converting}
                disabled={documents.length === 0}
                onClick={() => void handleConvert()}
              >
                {documents.length > 1
                  ? `Tümünü PDF olarak indir (${documents.length})`
                  : 'PDF olarak indir'}
              </Button>
            </Card>
          </Col>

          <Col xs={24} xl={14}>
            <Card
              className="panel-card preview-card"
              title={selected ? `Önizleme · ${selected.fileName}` : 'Önizleme'}
              extra={
                selected ? (
                  <Text type="secondary">
                    {settings.format.toUpperCase()} ·{' '}
                    {settings.orientation === 'portrait' ? 'Dikey' : 'Yatay'}
                  </Text>
                ) : null
              }
            >
              {selected?.html.trim() ? (
                <HtmlPreview key={selected.id} html={selected.html} />
              ) : (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Önizleme için HTML yükleyin veya örnek belgeyi açın"
                />
              )}
            </Card>
          </Col>
        </Row>
      </Content>
    </Layout>
  )
}
