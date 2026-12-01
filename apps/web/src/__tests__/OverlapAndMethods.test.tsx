import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MethodsIndexPage from "@/app/methods/page";
import MethodDetailPage from "@/app/methods/[slug]/page";
import OverlapCheckerPage from "@/app/overlap/page";

describe("Methods documentation pages", () => {
  it("renders all 4 quantitative method links on the Methods index page", () => {
    render(<MethodsIndexPage />);

    expect(
      screen.getByRole("heading", { name: /Quantitative Methods/i })
    ).toBeInTheDocument();

    const expectedSlugs = [
      "var-es",
      "look-through-overlap",
      "breaking-point",
      "risk-diff",
    ];

    for (const slug of expectedSlugs) {
      const link = screen
        .getAllByRole("link")
        .find((el) => el.getAttribute("href") === `/methods/${slug}`);
      expect(link).toBeDefined();
    }
  });

  it("renders method detail page with version, formulas, assumptions, and limitations", async () => {
    const element = await MethodDetailPage({
      params: Promise.resolve({ slug: "look-through-overlap" }),
    });
    render(element);

    expect(
      screen.getByRole("heading", {
        name: /Recursive Look-Through & Pairwise Fund Overlap/i,
      })
    ).toBeInTheDocument();
    expect(screen.getByText(/version: 1\.0\.0/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Formula Summary/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Assumptions/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Limitations/i })
    ).toBeInTheDocument();
  });
});

describe("Fictional Overlap Checker public page", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders fund selector, method link, and displays overlap results", async () => {
    render(<OverlapCheckerPage />);

    expect(
      screen.getByRole("heading", { name: /Fictional UCITS Overlap Checker/i })
    ).toBeInTheDocument();

    const methodLink = screen.getByRole("link", {
      name: /Look-Through & Overlap Method/i,
    });
    expect(methodLink).toHaveAttribute("href", "/methods/look-through-overlap");

    expect(
      screen.getByLabelText("Select ZZET00000017 Global Core")
    ).toBeChecked();
    expect(
      screen.getByLabelText("Select ZZET00000041 Tech Titans")
    ).toBeChecked();

    await waitFor(() => {
      expect(screen.getByText(/Global Core vs Tech Titans/i)).toBeInTheDocument();
    });

    // Global Core and Tech Titans share 8 holdings with 84.00% weight overlap
    expect(screen.getByText("84.00%")).toBeInTheDocument();
    expect(screen.getByText("80.00%")).toBeInTheDocument();
    expect(screen.getAllByText(/Aether Technologies/i).length).toBeGreaterThan(0);
  });

  it("updates overlap results when funds are toggled", async () => {
    render(<OverlapCheckerPage />);

    const ukCheckbox = screen.getByLabelText("Select ZZET00000066 UK Core");
    fireEvent.click(ukCheckbox);

    await waitFor(() => {
      expect(screen.getByText(/Global Core vs UK Core/i)).toBeInTheDocument();
      expect(screen.getByText(/Tech Titans vs UK Core/i)).toBeInTheDocument();
    });
  });

  it("shows validation message when fewer than 2 funds are selected", async () => {
    render(<OverlapCheckerPage />);

    fireEvent.click(screen.getByLabelText("Select ZZET00000041 Tech Titans"));

    await waitFor(() => {
      expect(
        screen.getByText(/Select at least 2 funds above to compute pairwise overlap/i)
      ).toBeInTheDocument();
    });
  });
});
