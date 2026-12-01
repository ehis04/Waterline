import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import XRayPage from "@/app/x-ray/page";

describe("XRayPage", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders portfolio selector, DepthToggle, KPI summary, header chips, and leaf holdings table", async () => {
    render(<XRayPage />);

    expect(
      screen.getByRole("heading", { name: /Portfolio Look-Through X-Ray/i })
    ).toBeInTheDocument();

    expect(screen.getByText(/Updated every 5 minutes/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Receipt hash/i)).toBeInTheDocument();

    const portfolioSelect = screen.getByLabelText("Select portfolio");
    expect(portfolioSelect).toBeInTheDocument();
    expect(portfolioSelect).toHaveValue("demo-core-etf");

    expect(screen.getByRole("group", { name: "Depth selector" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3+" })).toBeInTheDocument();

    expect(screen.getByText(/Look-Through HHI/i)).toBeInTheDocument();
    expect(screen.getByText(/Effective Positions \(1\/HHI\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Direct vs Indirect Weight/i)).toBeInTheDocument();
    expect(screen.getByText(/Residual \/ Unknown Weight/i)).toBeInTheDocument();

    const table = screen.getByRole("table");
    expect(table).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Ticker \/ Name/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /ISIN/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /^Direct Weight$/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /^Indirect Weight$/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Total Weight/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Source Funds/i })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("offline-demo")).toBeInTheDocument();
      expect(screen.getByText("Aether Technologies")).toBeInTheDocument();
    });
    expect(screen.getByText("ZZEQ01010018")).toBeInTheDocument();
  });

  it("updates displayed depth and holdings when DepthToggle is clicked", async () => {
    render(<XRayPage />);

    fireEvent.change(screen.getByLabelText("Select portfolio"), {
      target: { value: "demo-balanced" },
    });

    await waitFor(() => {
      expect(screen.getAllByText(/Depth 3\+: Full Leaf Look-Through/i).length).toBeGreaterThan(0);
    });
    expect(screen.getByText("Govt Bond 5-10Y")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() => {
      expect(screen.getAllByText(/Depth 2: Direct \+ 1-Hop/i).length).toBeGreaterThan(0);
    });
    expect(
      screen.getByText("Plumbline Global Aggregate Bond EUR-Hedged UCITS ETF (Dist)")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "1" }));
    await waitFor(() => {
      expect(screen.getAllByText(/Depth 1: Fund-Level/i).length).toBeGreaterThan(0);
    });
    expect(
      screen.getByText("Plumbline Balanced Multi-Asset FoF UCITS (Acc)")
    ).toBeInTheDocument();
    expect(screen.queryByText("Govt Bond 5-10Y")).not.toBeInTheDocument();
  });

  it("includes links to /methods/look-through-overlap and /overlap", async () => {
    render(<XRayPage />);

    await waitFor(() => {
      expect(screen.getByText("offline-demo")).toBeInTheDocument();
    });

    const methodLink = screen.getByRole("link", {
      name: /Look-Through & Overlap Method/i,
    });
    expect(methodLink).toHaveAttribute("href", "/methods/look-through-overlap");

    const overlapLink = screen.getByRole("link", {
      name: /Overlap Checker/i,
    });
    expect(overlapLink).toHaveAttribute("href", "/overlap");
  });
});
