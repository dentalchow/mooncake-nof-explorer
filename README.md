# Mooncake NoF 读写路径图解

从加速卡 HBM 里的 500 MB KV Cache 出发，跟踪一次远端 SSD 写入和一次完整回读。逐步切换两个方向，观察谁发起 DMA、谁拉取数据，以及同一段字节如何在不同层拆分。

**[在线打开交互图解](https://dentalchow.github.io/mooncake-nof-explorer/)** · **[下载独立 HTML](https://github.com/dentalchow/mooncake-nof-explorer/raw/refs/heads/main/index.html)** · 保存后直接用浏览器打开，不需要服务端、依赖包或联网。外部源码链接需要联网。

![写入阶段，目标节点发起 RDMA READ，KV 数据从计算节点流向存储节点](preview.png)

## 示例结果

假设单键、单个 NoF 副本，采用 2 MiB 对齐的连续主机缓冲区、4 KiB 逻辑块、128 KiB 提交与前端命令上限、4,096 B RDMA 路径 MTU。无额外拆分，每条命令一条非内联数据 WR。只统计单程成功的数据操作。

| 计量对象 | 500 MB | 500 MiB |
|---|---:|---:|
| 有效数据量 | 500,000,000 B | 524,288,000 B |
| 应用需补齐 | 2,816 B | 0 B |
| NoF 提交 | 3,814 × 128 KiB + 92 KiB | 4,000 × 128 KiB |
| NVMe-oF 数据命令 | 3,815 | 4,000 |
| RDMA 数据包 | 122,071 | 128,000 |
| SSD 逻辑块 | 122,071 | 128,000 |

两项计数相同源于示例中 MTU 恰好等于逻辑块大小。把 MTU 改成 2,048 B 即可观察到差别。另可将 NoF 提交改为 256 KiB，保持前端上限 128 KiB，观察 SPDK 的二次拆分。

**写入**时，大块数据由存储端发起 RDMA READ 拉取。**回读**时，存储端发起 RDMA WRITE 推回。应用先后负责 D2H 和 H2D。未对齐的对象须由上层处理。SSD 逻辑写入量不等于 NAND 物理编程量。数值是条件计算，未使用真实硬件测速。

## 适用范围

分析 [Mooncake C++ Store c8224ef](https://github.com/kvcache-ai/Mooncake/tree/c8224ef280c25f886dea9989af1cf3a10bc77593) 和 [SPDK v23.01.1](https://github.com/spdk/spdk/tree/v23.01.1)。使用普通单键 Put / Get、OFFSET 分配器、SPDK 软件 Target、RoCEv2 和 PCIe NVMe 单盘。其他引擎、直通方案和硬件拓扑请按实际配置判断。

页面内有源码行号、配置项、对齐算法、协议帧长和实机验证步骤。关键入口包括 [NoF 任务拆分](https://github.com/kvcache-ai/Mooncake/blob/c8224ef280c25f886dea9989af1cf3a10bc77593/mooncake-store/src/transfer_task.cpp#L565-L650)、[扇区换算](https://github.com/kvcache-ai/Mooncake/blob/c8224ef280c25f886dea9989af1cf3a10bc77593/mooncake-store/src/nof/spdk_initiator.cpp#L421-L456) 和 [RDMA 方向](https://github.com/spdk/spdk/blob/v23.01.1/lib/nvmf/rdma.c#L1309-L1323)。

## 校验与许可

执行 `node test.mjs` 检查 144 种参数组合的计数与字节守恒。测试无需安装第三方包。

本仓库的原创页面、插图和测试代码使用 [MIT 许可证](LICENSE)。引用的项目与资料遵循各自的许可。本项目为独立技术笔记。
