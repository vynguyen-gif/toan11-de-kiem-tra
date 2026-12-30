/**
 * =========================================================================
 * DIAGRAMS.JS — MODULE VẼ HÌNH JSXGRAPH ĐỘC LẬP (NẠP LƯỜI & CO GIÃN MOBILE)
 * Dùng chung cho exam.html (Đề 2 và mọi đề mới có hình vẽ trực quan).
 * =========================================================================
 */
(function () {
    "use strict";

    const DIAGRAM_RENDERERS = {
        /* Hình 1: Đường tròn lượng giác với điểm M ứng góc 120 độ */
        "unit_circle_120": {
            box: [-1.5, 1.5, 1.78, -1.5],
            width: 370,
            height: 330,
            isBBT: false,
            caption: "Đường tròn lượng giác tâm O, bán kính R = 1",
            render(board) {
                const rad = (120 * Math.PI) / 180;
                const mx = Math.cos(rad); // -0.5
                const my = Math.sin(rad); // sqrt(3)/2

                // Trục Ox, Oy
                board.create("arrow", [[-1.35, 0], [1.62, 0]], { strokeColor: "#475569", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -1.35], [0, 1.38]], { strokeColor: "#475569", strokeWidth: 1.6, fixed: true });
                board.create("text", [1.56, -0.16, "<i>x</i>"], { fontSize: 15, color: "#334155", fixed: true });
                board.create("text", [0.09, 1.32, "<i>y</i>"], { fontSize: 15, color: "#334155", fixed: true });

                // Đường tròn đơn vị
                const O = board.create("point", [0, 0], { visible: false, fixed: true });
                board.create("circle", [O, 1], { strokeColor: "#1d4ed8", strokeWidth: 2.2, fixed: true });

                // Cung góc 120 độ (từ A(1,0) tới M)
                board.create("point", [1, 0], { size: 3.5, fillColor: "#0f172a", strokeColor: "#0f172a", name: "", fixed: true });
                const M = board.create("point", [mx, my], { size: 4.5, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });

                // Cung tròn nhỏ chỉ hướng góc 120°
                const P1 = board.create("point", [0.32, 0], { visible: false, fixed: true });
                const P2 = board.create("point", [0.32 * mx, 0.32 * my], { visible: false, fixed: true });
                board.create("arc", [O, P1, P2], {
                    strokeColor: "#dc2626",
                    strokeWidth: 2,
                    lastArrow: { type: 2, size: 6 },
                    fixed: true
                });

                // Bán kính OM và đường gióng vuông góc
                board.create("segment", [O, M], { strokeColor: "#dc2626", strokeWidth: 2.2, fixed: true });
                board.create("segment", [M, [mx, 0]], { strokeColor: "#64748b", strokeWidth: 1.4, dash: 2, fixed: true });
                board.create("segment", [M, [0, my]], { strokeColor: "#64748b", strokeWidth: 1.4, dash: 2, fixed: true });
                board.create("point", [mx, 0], { size: 3, fillColor: "#1d4ed8", strokeColor: "#1d4ed8", name: "", fixed: true });
                board.create("point", [0, my], { size: 3, fillColor: "#1d4ed8", strokeColor: "#1d4ed8", name: "", fixed: true });

                // Nhãn tọa độ và điểm
                board.create("text", [-0.15, -0.15, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });
                board.create("text", [1.06, 0.16, "<i>A</i>(1; 0)"], { fontSize: 13.5, color: "#0f172a", fixed: true });
                board.create("text", [mx - 0.2, my + 0.14, "<b><i>M</i></b>"], { fontSize: 15, color: "#dc2626", fixed: true });
                board.create("text", [0.16, 0.34, "120°"], { fontSize: 14, color: "#dc2626", cssStyle: "font-weight:700;", fixed: true });
                board.create("text", [-1.24, -0.16, "−1"], { fontSize: 13, color: "#475569", fixed: true });
                board.create("text", [0.08, 1.08, "1"], { fontSize: 13, color: "#475569", fixed: true });
                board.create("text", [0.08, -1.12, "−1"], { fontSize: 13, color: "#475569", fixed: true });
            }
        },

        /* Hình 2: Đồ thị hàm số y = 2 sin(x) trên [-pi, 2pi] */
        "graph_2sinx": {
            box: [-3.7, 2.75, 7.0, -2.75],
            width: 560,
            height: 290,
            isBBT: true,
            caption: "Đồ thị hàm số trên đoạn [−π; 2π]",
            render(board) {
                const pi = Math.PI;
                [-pi, -pi / 2, pi / 2, pi, (3 * pi) / 2, 2 * pi].forEach(xv => {
                    board.create("segment", [[xv, -2.2], [xv, 2.2]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                [-2, -1, 1, 2].forEach(yv => {
                    board.create("segment", [[-3.4, yv], [6.6, yv]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });

                board.create("arrow", [[-3.5, 0], [6.8, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -2.5], [0, 2.6]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [6.55, -0.32, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.18, 2.45, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.32, -0.3, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                const xTicks = [
                    [-pi, "−π"],
                    [-pi / 2, "−π/2"],
                    [pi / 2, "π/2"],
                    [pi, "π"],
                    [(3 * pi) / 2, "3π/2"],
                    [2 * pi, "2π"]
                ];
                xTicks.forEach(([x, lbl]) => {
                    board.create("segment", [[x, -0.1], [x, 0.1]], { strokeColor: "#334155", strokeWidth: 1.4, fixed: true });
                    board.create("text", [x - 0.25, -0.36, lbl], { fontSize: 13, color: "#334155", fixed: true });
                });

                [[-2, "−2"], [-1, "−1"], [1, "1"], [2, "2"]].forEach(([y, lbl]) => {
                    board.create("segment", [[-0.12, y], [0.12, y]], { strokeColor: "#334155", strokeWidth: 1.4, fixed: true });
                    board.create("text", [-0.52, y + 0.04, lbl], { fontSize: 13, color: "#334155", fixed: true });
                });

                board.create("functiongraph", [x => 2 * Math.sin(x), -pi, 2 * pi], {
                    strokeColor: "#1d4ed8",
                    strokeWidth: 2.8,
                    fixed: true
                });

                [[-pi / 2, -2], [pi / 2, 2], [(3 * pi) / 2, -2]].forEach(([x, y]) => {
                    board.create("segment", [[x, 0], [x, y]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });
                    board.create("segment", [[0, y], [x, y]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });
                    board.create("point", [x, y], { size: 3.5, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                });
                [[-pi, 0], [0, 0], [pi, 0], [2 * pi, 0]].forEach(([x, y]) => {
                    board.create("point", [x, y], { size: 3, fillColor: "#1d4ed8", strokeColor: "#1d4ed8", name: "", fixed: true });
                });
            }
        },

        /* Hình 3: Đồ thị hàm số y = cos(2x) trên [-pi, pi] */
        "graph_cos2x": {
            box: [-3.75, 1.55, 3.85, -1.55],
            width: 560,
            height: 280,
            isBBT: true,
            caption: "Đồ thị hàm số y = cos(2x) trên đoạn [−π; π]",
            render(board) {
                const pi = Math.PI;
                [-pi, -pi / 2, pi / 2, pi].forEach(xv => {
                    board.create("segment", [[xv, -1.2], [xv, 1.2]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                [-1, 0.5, 1].forEach(yv => {
                    board.create("segment", [[-3.3, yv], [3.3, yv]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });

                board.create("arrow", [[-3.55, 0], [3.65, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -1.42], [0, 1.45]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [3.48, -0.18, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.14, 1.38, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.26, -0.18, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                [[-pi, "−π"], [-pi / 2, "−π/2"], [pi / 2, "π/2"], [pi, "π"]].forEach(([x, lbl]) => {
                    board.create("segment", [[x, -0.07], [x, 0.07]], { strokeColor: "#334155", strokeWidth: 1.4, fixed: true });
                    board.create("text", [x - 0.22, -0.22, lbl], { fontSize: 13, color: "#334155", fixed: true });
                });

                [[-1, "−1"], [0.5, "1/2"], [1, "1"]].forEach(([y, lbl]) => {
                    board.create("segment", [[-0.08, y], [0.08, y]], { strokeColor: "#334155", strokeWidth: 1.4, fixed: true });
                    board.create("text", [0.14, y + 0.03, lbl], { fontSize: 12.5, color: "#334155", fixed: true });
                });

                board.create("functiongraph", [x => Math.cos(2 * x), -pi, pi], {
                    strokeColor: "#0f766e",
                    strokeWidth: 2.8,
                    fixed: true
                });

                [[-pi, 1], [-pi / 2, -1], [0, 1], [pi / 2, -1], [pi, 1]].forEach(([x, y]) => {
                    board.create("point", [x, y], { size: 3.5, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                });
            }
        },

        /* Hình 4: Biểu đồ tần số ghép nhóm (Histogram) cho Phần 4 câu 4 */
        "histogram_p4q4": {
            box: [2, 20.5, 66, -3.5],
            width: 560,
            height: 300,
            isBBT: true,
            caption: "Biểu đồ tần số ghép nhóm thời gian hoàn thành bài tập của 40 học sinh lớp 11D",
            render(board) {
                const bins = [
                    { a: 10, b: 20, f: 5, color: "#60a5fa" },
                    { a: 20, b: 30, f: 11, color: "#3b82f6" },
                    { a: 30, b: 40, f: 16, color: "#1d4ed8" },
                    { a: 40, b: 50, f: 5, color: "#3b82f6" },
                    { a: 50, b: 60, f: 3, color: "#60a5fa" }
                ];

                [4, 8, 12, 16].forEach(y => {
                    board.create("segment", [[8, y], [62, y]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });

                board.create("arrow", [[8, 0], [64.5, 0]], { strokeColor: "#334155", strokeWidth: 1.8, fixed: true });
                board.create("arrow", [[8, 0], [8, 19.5]], { strokeColor: "#334155", strokeWidth: 1.8, fixed: true });
                board.create("text", [54, -2.5, "Thời gian (phút)"], { fontSize: 13, color: "#334155", cssStyle: "font-weight:700;", fixed: true });
                board.create("text", [9.5, 19.0, "Số học sinh"], { fontSize: 13, color: "#334155", cssStyle: "font-weight:700;", fixed: true });

                [0, 4, 8, 12, 16].forEach(y => {
                    board.create("segment", [[7.3, y], [8.6, y]], { strokeColor: "#334155", strokeWidth: 1.4, fixed: true });
                    board.create("text", [4.2, y + 0.2, String(y)], { fontSize: 13, color: "#334155", fixed: true });
                });

                bins.forEach(bin => {
                    board.create("polygon", [
                        [bin.a, 0], [bin.b, 0], [bin.b, bin.f], [bin.a, bin.f]
                    ], {
                        fillColor: bin.color,
                        fillOpacity: 0.85,
                        borders: { strokeColor: "#1e3a8a", strokeWidth: 1.6 },
                        vertices: { visible: false },
                        fixed: true
                    });
                    board.create("text", [(bin.a + bin.b) / 2 - 1.1, bin.f + 1.0, `<b>${bin.f}</b>`], {
                        fontSize: 14,
                        color: "#0f172a",
                        fixed: true
                    });
                });

                [10, 20, 30, 40, 50, 60].forEach(x => {
                    board.create("segment", [[x, -0.45], [x, 0.45]], { strokeColor: "#334155", strokeWidth: 1.5, fixed: true });
                    board.create("text", [x - 1.5, -1.4, String(x)], { fontSize: 13, color: "#334155", fixed: true });
                });
            }
        },

        /* Hình 5 (Toán 10): Miền nghiệm bất phương trình 3x + 2y <= 6 */
        "k10_feasible_region": {
            box: [-2.2, 4.6, 4.6, -2.0],
            width: 400,
            height: 310,
            isBBT: false,
            caption: "Miền nghiệm của bất phương trình bậc nhất hai ẩn (phần không gạch)",
            render(board) {
                for (let x = -2; x <= 4; x++) {
                    if (x !== 0) board.create("segment", [[x, -1.8], [x, 4.2]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                }
                for (let y = -1; y <= 4; y++) {
                    if (y !== 0) board.create("segment", [[-2, y], [4.3, y]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                }
                // Phần bị gạch (3x + 2y > 6)
                board.create("polygon", [[-1, 4.5], [4.5, 4.5], [4.5, -2.0], [3.33, -2.0]], {
                    fillColor: "#94a3b8",
                    fillOpacity: 0.28,
                    borders: { visible: false },
                    vertices: { visible: false },
                    fixed: true
                });
                // Vẽ các nét gạch chéo minh họa nửa mặt phẳng bị loại
                for (let t = -0.6; t <= 3.0; t += 0.45) {
                    const yLine = (6 - 3 * t) / 2;
                    board.create("segment", [[t, yLine], [t + 0.55, yLine + 0.42]], { strokeColor: "#64748b", strokeWidth: 1.2, fixed: true });
                }
                // Trục Ox, Oy
                board.create("arrow", [[-2.0, 0], [4.4, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -1.8], [0, 4.4]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [4.18, -0.32, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.16, 4.22, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.34, -0.32, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                // Đường thẳng bờ d: 3x + 2y = 6
                board.create("segment", [[-0.8, 4.2], [3.2, -1.8]], { strokeColor: "#047857", strokeWidth: 2.6, fixed: true });
                board.create("point", [2, 0], { size: 4, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                board.create("point", [0, 3], { size: 4, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                board.create("text", [2.05, -0.38, "<b>2</b>"], { fontSize: 14, color: "#dc2626", fixed: true });
                board.create("text", [-0.38, 3.05, "<b>3</b>"], { fontSize: 14, color: "#dc2626", fixed: true });
                board.create("text", [2.65, -0.85, "<i>d</i>"], { fontSize: 15, color: "#047857", cssStyle: "font-weight:700;", fixed: true });
            }
        },

        /* Hình 6 (Toán 10): Đồ thị parabol y = x^2 - 2x - 3 */
        "k10_parabola": {
            box: [-2.6, 4.2, 4.8, -5.0],
            width: 410,
            height: 320,
            isBBT: true,
            caption: "Đồ thị parabol (P) trong mặt phẳng tọa độ Oxy",
            render(board) {
                [-2, -1, 1, 2, 3, 4].forEach(x => {
                    board.create("segment", [[x, -4.6], [x, 3.8]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                [-4, -3, -2, -1, 1, 2, 3].forEach(y => {
                    board.create("segment", [[-2.3, y], [4.4, y]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                board.create("arrow", [[-2.4, 0], [4.6, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -4.8], [0, 4.0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [4.38, -0.4, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.18, 3.78, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.36, -0.42, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                board.create("functiongraph", [x => x * x - 2 * x - 3, -1.85, 3.85], { strokeColor: "#047857", strokeWidth: 2.8, fixed: true });

                // Đường gióng đỉnh I(1; -4)
                board.create("segment", [[1, 0], [1, -4]], { strokeColor: "#94a3b8", strokeWidth: 1.4, dash: 2, fixed: true });
                board.create("segment", [[0, -4], [1, -4]], { strokeColor: "#94a3b8", strokeWidth: 1.4, dash: 2, fixed: true });

                [[-1, 0], [3, 0], [0, -3]].forEach(([x, y]) => {
                    board.create("point", [x, y], { size: 3.5, fillColor: "#047857", strokeColor: "#047857", name: "", fixed: true });
                });
                board.create("point", [1, -4], { size: 4.5, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });

                board.create("text", [-1.35, 0.35, "−1"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [0.92, 0.35, "1"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [3.08, 0.35, "3"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [-0.52, -3.05, "−3"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [-0.52, -4.05, "−4"], { fontSize: 13.5, color: "#dc2626", fixed: true });
                board.create("text", [1.18, -4.35, "<b><i>I</i>(1; −4)</b>"], { fontSize: 13.5, color: "#dc2626", fixed: true });
            }
        },

        /* Hình 7 (Toán 12): Đồ thị hàm bậc ba y = x^3 - 3x + 1 */
        "k12_cubic_graph": {
            box: [-3.0, 4.4, 3.2, -2.8],
            width: 410,
            height: 310,
            isBBT: true,
            caption: "Đồ thị hàm số bậc ba y = f(x)",
            render(board) {
                [-2, -1, 1, 2].forEach(x => {
                    board.create("segment", [[x, -2.5], [x, 4.0]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                [-2, -1, 1, 2, 3].forEach(y => {
                    board.create("segment", [[-2.7, y], [2.9, y]], { strokeColor: "#e2e8f0", strokeWidth: 1, dash: 2, fixed: true });
                });
                board.create("arrow", [[-2.8, 0], [3.05, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -2.6], [0, 4.2]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [2.85, -0.34, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.14, 3.98, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.28, -0.32, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                board.create("functiongraph", [x => x * x * x - 3 * x + 1, -2.05, 2.08], { strokeColor: "#4338ca", strokeWidth: 2.8, fixed: true });

                // Cực đại (-1; 3) và cực tiểu (1; -1)
                board.create("segment", [[-1, 0], [-1, 3]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });
                board.create("segment", [[0, 3], [-1, 3]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });
                board.create("segment", [[1, 0], [1, -1]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });
                board.create("segment", [[0, -1], [1, -1]], { strokeColor: "#94a3b8", strokeWidth: 1.3, dash: 2, fixed: true });

                board.create("point", [-1, 3], { size: 4.2, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                board.create("point", [1, -1], { size: 4.2, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });
                board.create("point", [0, 1], { size: 3.2, fillColor: "#4338ca", strokeColor: "#4338ca", name: "", fixed: true });

                board.create("text", [-1.25, -0.34, "−1"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [0.95, 0.28, "1"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [0.16, 3.05, "<b>3</b>"], { fontSize: 14, color: "#dc2626", fixed: true });
                board.create("text", [-0.46, -1.05, "−1"], { fontSize: 13.5, color: "#dc2626", fixed: true });
                board.create("text", [0.16, 1.08, "1"], { fontSize: 13, color: "#334155", fixed: true });
            }
        },

        /* Hình 8 (Toán 12): Đồ thị hàm phân thức y = (x + 1)/(x - 1) */
        "k12_rational_graph": {
            box: [-3.4, 5.2, 5.2, -3.4],
            width: 410,
            height: 320,
            isBBT: false,
            caption: "Đồ thị hàm phân thức bậc nhất trên bậc nhất có hai đường tiệm cận nét đứt",
            render(board) {
                board.create("arrow", [[-3.2, 0], [5.0, 0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("arrow", [[0, -3.2], [0, 5.0]], { strokeColor: "#334155", strokeWidth: 1.6, fixed: true });
                board.create("text", [4.75, -0.38, "<i>x</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [0.2, 4.72, "<i>y</i>"], { fontSize: 15, color: "#0f172a", fixed: true });
                board.create("text", [-0.42, -0.4, "<i>O</i>"], { fontSize: 14, color: "#0f172a", fixed: true });

                // Tiệm cận đứng x = 1 và tiệm cận ngang y = 1
                board.create("segment", [[1, -3.1], [1, 4.9]], { strokeColor: "#dc2626", strokeWidth: 1.6, dash: 3, fixed: true });
                board.create("segment", [[-3.1, 1], [4.9, 1]], { strokeColor: "#dc2626", strokeWidth: 1.6, dash: 3, fixed: true });

                // Hai nhánh đồ thị
                board.create("functiongraph", [x => (x + 1) / (x - 1), -3.1, 0.56], { strokeColor: "#4338ca", strokeWidth: 2.7, fixed: true });
                board.create("functiongraph", [x => (x + 1) / (x - 1), 1.44, 4.9], { strokeColor: "#4338ca", strokeWidth: 2.7, fixed: true });

                // Điểm đặc biệt: (0; -1), (-1; 0), tâm đối xứng (1; 1)
                board.create("point", [0, -1], { size: 3.8, fillColor: "#4338ca", strokeColor: "#4338ca", name: "", fixed: true });
                board.create("point", [-1, 0], { size: 3.8, fillColor: "#4338ca", strokeColor: "#4338ca", name: "", fixed: true });
                board.create("point", [1, 1], { size: 3.5, fillColor: "#dc2626", strokeColor: "#dc2626", name: "", fixed: true });

                board.create("text", [1.14, -0.42, "<b>1</b>"], { fontSize: 14, color: "#dc2626", fixed: true });
                board.create("text", [-0.42, 1.15, "<b>1</b>"], { fontSize: 14, color: "#dc2626", fixed: true });
                board.create("text", [-1.35, -0.45, "−1"], { fontSize: 13.5, color: "#334155", fixed: true });
                board.create("text", [-0.62, -1.08, "−1"], { fontSize: 13.5, color: "#334155", fixed: true });
            }
        }
    };

    let activeBoards = [];
    let renderedDiagrams = {};
    let jsxAssetsRequested = false;

    function destroyAllBoards() {
        if (typeof JXG !== "undefined" && JXG.JSXGraph) {
            activeBoards.forEach(b => {
                try { JXG.JSXGraph.freeBoard(b); } catch (e) {}
            });
        }
        activeBoards = [];
        renderedDiagrams = {};
    }

    function ensureJsxGraphLoaded(onReady) {
        if (typeof JXG !== "undefined") {
            onReady();
            return;
        }
        if (!jsxAssetsRequested) {
            jsxAssetsRequested = true;
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = "https://cdn.jsdelivr.net/npm/jsxgraph/distrib/jsxgraph.css";
            document.head.appendChild(link);

            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/npm/jsxgraph/distrib/jsxgraphcore.js";
            script.onload = onReady;
            script.onerror = () => console.error("Không thể tải thư viện JSXGraph từ CDN.");
            document.head.appendChild(script);
        } else {
            const waitId = setInterval(() => {
                if (typeof JXG !== "undefined") {
                    clearInterval(waitId);
                    onReady();
                }
            }, 100);
        }
    }

    function applyResponsiveDiagramHeight(el, cfg) {
        if (!el || !cfg) return;
        const baseW = cfg.width || 520;
        const baseH = cfg.height || 280;
        const parentW = el.parentElement ? el.parentElement.clientWidth : 0;
        const cw = parentW > 0 ? Math.min(baseW, parentW) : Math.min(baseW, el.clientWidth || baseW);
        const targetH = cw < baseW ? Math.max(175, Math.round(baseH * (cw / baseW))) : baseH;
        el.style.width = cw + "px";
        el.style.height = targetH + "px";
    }

    function ensureDiagramRendered(q, onTypeset) {
        if (!q || !q.diagramId || !DIAGRAM_RENDERERS[q.diagramId]) return;
        const jxgDomId = "jxg-" + q.id;
        const el = document.getElementById(jxgDomId);
        if (!el || el.offsetParent === null) return; // chưa hiển thị thì đợi khi hiện mới vẽ
        const cfg = DIAGRAM_RENDERERS[q.diagramId];
        applyResponsiveDiagramHeight(el, cfg);
        if (renderedDiagrams[q.id]) {
            try {
                const board = renderedDiagrams[q.id];
                if (board && typeof board.resizeContainer === "function") {
                    board.resizeContainer(el.clientWidth, el.clientHeight);
                }
            } catch (e) {}
            return;
        }
        ensureJsxGraphLoaded(() => {
            const target = document.getElementById(jxgDomId);
            if (!target || target.offsetParent === null || renderedDiagrams[q.id]) return;
            applyResponsiveDiagramHeight(target, cfg);
            try {
                const board = JXG.JSXGraph.initBoard(jxgDomId, {
                    boundingbox: cfg.box,
                    keepaspectratio: !cfg.isBBT,
                    axis: false,
                    showNavigation: false,
                    showCopyright: false,
                    pan: { enabled: false },
                    zoom: { enabled: false },
                    drag: { enabled: false },
                    browserPan: true
                });
                cfg.render(board);
                activeBoards.push(board);
                renderedDiagrams[q.id] = board;
                if (typeof onTypeset === "function") onTypeset([target]);
            } catch (e) {
                console.error("Lỗi khi vẽ hình JSXGraph cho " + jxgDomId, e);
            }
        });
    }

    function getConfig(diagramId) {
        return diagramId ? (DIAGRAM_RENDERERS[diagramId] || null) : null;
    }

    function register(diagramId, def) {
        if (diagramId && def) DIAGRAM_RENDERERS[diagramId] = def;
    }

    window.ExamDiagrams = {
        RENDERERS: DIAGRAM_RENDERERS,
        getConfig,
        register,
        destroyAllBoards,
        applyResponsiveDiagramHeight,
        ensureDiagramRendered
    };
})();
