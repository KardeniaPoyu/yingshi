# 应时 · Yingshi

**等客户确认初稿，再提醒我发报价单。** 应时从你提供的消息中判断条件是否成立，展示触发提醒的原文。如果对方后来改口，你可以回到证据处重新判断。

Offline Chinese-language reminders for Windows. Match incoming text, screenshots and documents against conditions using two local ONNX models. No API key required.

[下载 v1.1.0 · Windows x64](https://github.com/KardeniaPoyu/yingshi/releases/download/v1.1.0/Yingshi-v1.1.0-windows-x64.zip) · [版本说明与校验文件](https://github.com/KardeniaPoyu/yingshi/releases/tag/v1.1.0) · [使用说明](quickstart.txt) · [参与开发](CONTRIBUTING.md) · [MIT](LICENSE)

![工作台捕捉到客户已确认初稿的原文，并把发报价单列入待处理](docs/active.png)

## v1.1.0 有哪些变化

- **工作台**把新建提醒放在左侧，消息输入与匹配结果放在中间，右侧月历显示定时安排。
- **月历**可以按日期查看兜底检查和稍后提醒。切换月份时会保留尚未分析的草稿。
- **键盘操作**支持 Ctrl + N 新建提醒、Ctrl + Enter 分析消息。选中日期后，用左右键移动一天，上下键移动一周。

从 v1.0.0 升级时，请先退出旧版，把新版本完整解压到新目录。同一 Windows 账户下会继续使用已有的本机记录。建议先在设置中导出备份并妥善保管，备份文件为明文。

## 第一次使用

1. 在 Releases 下载 **Yingshi-v1.1.0-windows-x64.zip**，完整解压，打开 **应时.exe**。便携版包含模型和运行库，未做数字签名。推荐 Windows 11 x64，需要 Edge WebView2 Runtime，中文图片识别还需简体中文 OCR 语言包。
2. 在工作台找到「把报价单发给客户」，点击「试一试」，再点击「试试未发生」，观察为什么仍要等待。
3. 点击「用这条提醒」并保存。回到工作台粘贴「客户回复，初稿已确认，按这个走。」并点击「分析消息」。核对原文后自行决定是否发出报价单。

<details>
<summary>查看首次启动时的示例工作台</summary>

![新用户可以先试用报价、开票和取件三个示例](docs/home.png)

</details>

## 用月历安排检查

工作台的月历只标记有明确时间的事项。选择未来日期，点击「安排」右侧的加号，创建提醒时会预填那天上午 9 点，可以修改。即使消息始终没有到来，到了兜底时间也会提醒你检查。方向键可以按天或按周移动，窄窗口里月历会移到提醒列表下方。

例如，明早 9 点检查客户是否确认了初稿，下午 3 点检查校样是否送到。选中日期即可查看当天的两条安排，点击其中一条可打开详情。

![月历中选中一天，右侧列出当天两项兜底检查](docs/calendar.png)

## 当消息发生变化

中文语义检索先找相关段落，多语言推断模型再配合否定、时间和更正规则判断是否满足条件。遇到相互矛盾的消息，请检查上下文。应用不会替你发送消息。

![更正消息的复核界面](docs/conflict.png)

## 数据与隐私

推理在本机 CPU 上完成。你可以粘贴文字或导入文件，也可以自行启用投递箱和快捷键。应用不会登录聊天账户。记录使用当前 Windows 账户的 DPAPI 保护。投递箱里的原始文件由你自行保管。请勿在 Issue 中附上私人消息或本机数据目录。

## 许可

原创代码和插画使用 [MIT 许可证](LICENSE)。界面内嵌 [Tabler Icons 3.34.1](https://github.com/tabler/tabler-icons) 的部分线性图标和 [Radix Colors 3.0.0](https://www.radix-ui.com/colors) 的 Sand、Tomato 色阶。两者均按 MIT 许可分发，见 [图标许可](licenses/tabler-icons.txt) 和 [色彩许可](licenses/radix-colors.txt)。[模型来源和许可](models-notices.txt) 单独列出。下载包内的第三方组件按各自许可分发，详情见包内 licenses 目录。

## 构建

在 Windows 11 x64 上使用 PowerShell 7、.NET Framework 4.8 系列、Windows 系统元数据和 Edge WebView2 Runtime。若要识别中文截图，还需要简体中文 OCR 语言包。构建目录请放在可写的普通文件夹中。运行阶段不联网下载模型。

**方式一，使用已有的便携版和 Roslyn 编译器。** 在源码根目录执行以下两行，将路径换成你的实际目录。使用 Microsoft.Net.Compilers.Toolset 4.14.0 自带的 net472 版编译器，无需 Python。

```powershell
.\bootstrap.ps1 -Portable 'D:\应用\应时' -Compiler 'D:\Roslyn\tasks\net472\csc.exe'
.\validate.ps1 -Portable 'D:\应用\应时' -Compiler 'D:\Roslyn\tasks\net472\csc.exe' -WindowTests
```

**方式二，从固定版本恢复依赖。** 需要可访问 NuGet 与 Hugging Face 的网络、curl.exe 及 Python 3.10+。词表转换只用 Python 标准库。首次构建建议预留约 1 GB 可用空间。

```powershell
.\bootstrap.ps1 -Python 'python'
.\validate.ps1 -WindowTests
.\publish.ps1
```

程序在 `build\应时.exe`。方式二可用 publish.ps1 收集全套依赖、模型许可和校验值，发布到新的 `dist\应时` 文件夹。模型原始地址固定到具体仓库版本。若更换构建方式或模型，请使用新的干净源码目录，以免复用旧的 DLL 和模型。源包不重复打包运行库和模型。

## 结构

- `src/Embedder.cs` 在 CPU 上运行两个量化 ONNX 模型。中文 BERT 分词用 WordPiece，MiniLM 使用独立实现的 Unigram 分词。Unicode 正规化是近似实现，边缘字符可能与上游库不同。
- `src/Matcher.cs` 按段落构造候选、计算向量相似度、推断文本关系、检查否定和时间，并在原文中寻找可能的后续更正。门槛是产品启发式参数，分数没有做概率校准。
- `src/Files.cs` 负责 Windows OCR、DOCX、纯文本读入和当前 Windows 账户下的 DPAPI 加密写入。
- `src/Window.cs` 为 WinForms 与 WebView2 宿主。前端资源编入 EXE，使用本机内存响应，不启动本地 HTTP 服务。只有设置里开启后才接收投递箱新文件或注册带入剪贴板的快捷键。
- `src/ui/logic.js` 管理状态、约定拆句、兜底时间、反馈及更正。补充说法与误报是逐条提醒的本机配置，不更新任何模型权重。
- `src/ui/app.js`、`app.css`、`icons.js`、`index.html` 构成桌面界面。应用标志和山水插画为原创的程序化图形，成品资源已经包含在源码。可选的 `design/landscape.cjs` 用 Node.js、@napi-rs/canvas 和 sharp 再生成这些资源，常规构建无需这三个依赖。
- `qa/` 包含合成消息、状态测试、截图示例和离线检查程序。请勿用真实个人记录作为测试夹具。界面测试会重置源码目录下的 `qa/user` 专用测试数据。QA 编译版只用于本地验证，不能发布。验证完成后脚本重新生成正式版。
- `reports/` 包含首轮及修正后结果。修正后通过 184/184 条合成回归用例。其中，102 条预期等待，39 条必须直接触发，43 条允许待处理或待确认。最后一批 48 条修正前通过 44 条。开发中已参考所有失败用例，不应用这些数据估计真实准确率。

## 使用边界

最多保留 2,000 条提醒。待匹配和更正复核共用 250 个比较名额，优先安排等待中的提醒和待确认项。输入一次不超过 14,000 字、180 个片段，单个文件不超过 10 MB。消息记录上限为 120 条，累计序列化字符过多时更早淘汰。图像只保留 OCR 提取的文字，未经应用修改的投递箱源文件仍由用户管理。

桌面应用不包含第三方聊天凭据、录屏、直接控制其他应用或代为发送消息的能力。提醒需要核对原文。程序退出后不再接收文件或发送通知。更多信息见 quickstart.txt。

