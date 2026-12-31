# 循环水泵房 · Go2 设备智能巡检

**在线体验：** <https://lllw-tw.github.io/mini-pump-patrol/>

这是一个自建的 12 × 8 × 4.2 m 小型循环水泵房巡检演示：6 台设备、6 个停靠点、
7 段通道、25.23 m 闭环。页面包含 Three.js 三维泵房、Go2 数字孪生、自主巡检、
实时地图、异常警示、设备取证、应用内报告及 PDF / 视频 / 路线图。

![完成界面](outputs/app_final.png)

## 本次结果

- 3 台可见外观正常：P01 1号循环水泵、P04 双联滤水器、P06 变频控制柜组。
- 3 台发现异常：P02 2号循环水泵护罩缺失并见油渍、P03 立式稳压罐局部锈蚀、
  P05 板式换热器下部渗漏。
- 三处异常是合成演示场景中预设的可见外观缺陷，用来展示异常识别、警示和报告
  流程，不对应真实在用设备；“正常/异常”均为合成模型上的固定规则输出。

## 公开访问说明

这是纯静态展示站点，访客可以查看上一轮结果，也可以点击“重新巡检”重播完整流程。
访客重播的结果只保留在当前浏览器页面，**不会写回正式报告或覆盖站点的历史记录**。

原汽机房项目及本机工作区不会随该站点发布。

## 站内文件

- 巡检报告：[PDF](outputs/inspection_report.pdf) · [Markdown](outputs/inspection_report.md) ·
  [浏览器版](outputs/inspection_report.html) · [JSON](outputs/inspection_report.json)
- 巡检路线图：[route_plan.png](outputs/route_plan.png)
- 实时巡检录屏：[demo_patrol.mp4](outputs/demo_patrol.mp4)
- 应用内报告截图：[report_ui_final.png](outputs/report_ui_final.png)
