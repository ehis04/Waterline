import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import StressPage from "@/app/stress/page";
import RiskDiffPage from "@/app/risk-diff/page";
import ReceiptsPage from "@/app/receipts/page";

describe("Stress Studio page", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders mode tabs, switches to Breaking Point mode, and displays d* and loss threshold", async () => {
    render(<StressPage />);

    expect(
      screen.getByRole("heading", { name: /Stress Studio/i })
    ).toBeInTheDocument();

    const historicalTab = screen.getByRole("tab", {
      name: /Historical Scenarios/i,
    });
    const whatIfTab = screen.getByRole("tab", {
      name: /Hypothetical What-If/i,
    });
    const breakingPointTab = screen.getByRole("tab", {
      name: /Breaking Point/i,
    });

    expect(historicalTab).toBeInTheDocument();
    expect(whatIfTab).toBeInTheDocument();
    expect(breakingPointTab).toBeInTheDocument();

    const methodLink = screen.getByRole("link", {
      name: /Breaking Point Method/i,
    });
    expect(methodLink).toHaveAttribute("href", "/methods/breaking-point");

    fireEvent.click(breakingPointTab);

    await waitFor(() => {
      expect(
        screen.getByLabelText(/Target Loss Threshold/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Mahalanobis d\*/i)).toBeInTheDocument();
    });

    expect(screen.getByText("unconstrained")).toBeInTheDocument();
    expect(screen.getByText("equity_only")).toBeInTheDocument();
    expect(screen.getByText("equity_capped")).toBeInTheDocument();
  });

  it("switches to Hypothetical What-If mode and displays Rule Q-31 override controls", async () => {
    render(<StressPage />);

    fireEvent.click(
      screen.getByRole("tab", { name: /Hypothetical What-If/i })
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Asset Override \(Rule Q-31\)/i)
      ).toBeInTheDocument();
    });
    expect(
      screen.getByLabelText(/Equity Factor Shock/i)
    ).toBeInTheDocument();
  });
});

describe("Risk Diff page", () => {
  it("renders Shapley decomposition effects and method link", () => {
    render(<RiskDiffPage />);

    expect(
      screen.getByRole("heading", { name: /Risk Diff/i })
    ).toBeInTheDocument();

    expect(screen.getByText(/Total Risk Delta/i)).toBeInTheDocument();
    expect(screen.getByText(/Weight \/ Allocation Effect/i)).toBeInTheDocument();
    expect(screen.getByText(/Covariance \/ Market Effect/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Top Risk Contributors/i })
    ).toBeInTheDocument();

    const methodLink = screen.getByRole("link", {
      name: /Risk Diff Shapley Method/i,
    });
    expect(methodLink).toHaveAttribute("href", "/methods/risk-diff");
  });
});

describe("Receipts verifier page", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders verifier form, sample receipt button, and verifies valid and tampered payloads", async () => {
    render(<ReceiptsPage />);

    expect(
      screen.getByRole("heading", { name: /Receipt Verifier/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: /Receipt verification form/i })
    ).toBeInTheDocument();

    const loadSampleBtn = screen.getByRole("button", {
      name: /Load Sample Receipt/i,
    });
    const loadTamperedBtn = screen.getByRole("button", {
      name: /Load Tampered Sample/i,
    });
    const verifyBtn = screen.getByRole("button", {
      name: /Verify Receipt/i,
    });

    expect(loadSampleBtn).toBeInTheDocument();
    expect(verifyBtn).toBeInTheDocument();

    fireEvent.click(loadSampleBtn);
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(screen.getByText(/^Valid$/i)).toBeInTheDocument();
    });

    fireEvent.click(loadTamperedBtn);
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(screen.getByText(/^Tampered$/i)).toBeInTheDocument();
    });
  });
});
