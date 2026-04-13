"use client";

import { useState, useEffect } from "react";
import { ethers } from "ethers";
import { TldParser } from "@onsol/tldparser"; // SDK para resolver nombres

declare global {
  interface Window {
    ethereum?: any;
  }
}

export default function Home() {
  const [wallet, setWallet] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [txCount, setTxCount] = useState<number | null>(null);
  const [lastTxDate, setLastTxDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [displayBalance, setDisplayBalance] = useState(0);
  const [connectedWallet, setConnectedWallet] = useState<string | null>(null);
  const [addresses, setAddresses] = useState("");
  const [amount, setAmount] = useState("");
  const [divideMode, setDivideMode] = useState(false);

  const provider = new ethers.JsonRpcProvider("https://mainnet-rpc.monad.xyz");

  // ✅ Resolver dominios (.mon, .chog, etc.)
  const resolver = new TldParser({
    network: {
      chainId: 10143, // Monad Mainnet
      name: "Monad Mainnet",
      rpcUrl: "https://mainnet-rpc.monad.xyz",
    },
  });

  // ✅ Resuelve dominio si es necesario
  async function resolveIfNeeded(input: string): Promise<string> {
    if (ethers.isAddress(input)) return input;

    try {
      const result = await resolver.getOwnerFromDomainTld(input);
      const owner = result?.owner;

      if (!owner || owner === ethers.ZeroAddress)
        throw new Error("Domain not found");

      return owner;
    } catch (err) {
      console.warn(`⚠️ Could not resolve domain ${input}:`, err);
      throw new Error(`Cannot resolve domain: ${input}`);
    }
  }

  // ✅ Verifica que MetaMask esté en Monad Mainnet
  const ensureMonadNetwork = async () => {
    const targetChainId = "0x27af"; // 10143 en hexadecimal
    try {
      const currentChain = await window.ethereum.request({
        method: "eth_chainId",
      });
      if (currentChain !== targetChainId) {
        try {
          await window.ethereum.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: targetChainId }],
          });
        } catch (switchError: any) {
          if (switchError.code === 4902) {
            await window.ethereum.request({
              method: "wallet_addEthereumChain",
              params: [
                {
                  chainId: targetChainId,
                  chainName: "Monad Mainnet",
                  rpcUrls: ["https://mainnet-rpc.monad.xyz"],
                  nativeCurrency: {
                    name: "Monad",
                    symbol: "MON",
                    decimals: 18,
                  },
                  blockExplorerUrls: ["https://monadscan.io"],
                },
              ],
            });
          } else throw switchError;
        }
      }
    } catch (err) {
      console.error("❌ Error ensuring Monad network:", err);
      alert("Could not switch to Monad Mainnet. Please check MetaMask.");
      throw err;
    }
  };

  // 💫 Animación del balance
  useEffect(() => {
    if (balance === null) return;
    let start = 0;
    const duration = 800;
    const stepTime = 16;
    const steps = Math.max(1, Math.floor(duration / stepTime));
    const increment = balance / steps;

    const interval = setInterval(() => {
      start += increment;
      if (start >= balance) {
        setDisplayBalance(Number(balance.toFixed(4)));
        clearInterval(interval);
      } else {
        setDisplayBalance(Number(start.toFixed(4)));
      }
    }, stepTime);
    return () => clearInterval(interval);
  }, [balance]);

  // 🔗 Conectar MetaMask
  const connectWallet = async () => {
    if (!window.ethereum) return alert("Please install MetaMask first.");
    try {
      await ensureMonadNetwork();

      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const signer = await browserProvider.getSigner();
      const address = await signer.getAddress();

      setConnectedWallet(address);
      setWallet(address);
      alert(`✅ Wallet connected: ${address}`);
    } catch (err: any) {
      console.error(err);
      alert(`❌ Failed to connect wallet: ${err.message}`);
    }
  };

  // 📊 Obtener balance y transacciones
  const getBalance = async () => {
    if (!wallet) return alert("Please paste or connect a wallet address first.");
    try {
      setLoading(true);

      const resolved = await resolveIfNeeded(wallet);

      const balanceWei = await provider.getBalance(resolved);
      const balanceEth = parseFloat(ethers.formatEther(balanceWei));
      setBalance(balanceEth);

      const txCnt = await provider.getTransactionCount(resolved);
      setTxCount(txCnt);
      setLastTxDate("Unavailable on mainnet");
    } catch (err: any) {
      console.error(err);
      alert(`Error fetching data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // 🚀 Enviar MON a múltiples direcciones o dominios
  const handleSend = async () => {
    if (!connectedWallet) return alert("Connect your wallet first!");
    if (!amount || parseFloat(amount) <= 0) return alert("Enter a valid amount");
    if (!addresses.trim()) return alert("Enter at least one address");

    const recipients = addresses
      .split(/\s|,|\n/)
      .map((a) => a.trim())
      .filter((a) => a.length > 0);

    const totalAmount = parseFloat(amount);
    const perWalletAmount = divideMode
      ? (totalAmount / recipients.length).toFixed(6)
      : totalAmount.toString();

    if (
      !window.confirm(
        `Send ${
          divideMode
            ? `${perWalletAmount} MON to each (${totalAmount} total)`
            : `${totalAmount} MON to all (${totalAmount * recipients.length} total)`
        }?`
      )
    )
      return;

    try {
      await ensureMonadNetwork();
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      const signer = await browserProvider.getSigner();

      for (const input of recipients) {
        const to = await resolveIfNeeded(input);
        const tx = await signer.sendTransaction({
          to,
          value: ethers.parseEther(perWalletAmount),
        });
        console.log(`✅ Sent to ${input} (${to}): ${tx.hash}`);
      }

      alert(`🚀 Successfully sent MON to ${recipients.length} recipients!`);
    } catch (err: any) {
      console.error("TX Error:", err);
      alert(`❌ Transaction failed: ${err.message}`);
    }
  };

  const getDynamicMessage = () => {
    if (balance === null) return "";
    if (balance === 0) return "0 MON? Time to load up on Monad! 💰";
    if (balance < 100) return "Not bad, but you can always stack a bit more 💪";
    return "Whale mode activated 🐋 Keep stacking MON!";
  };

  return (
    <main
      className={`min-h-screen flex flex-col items-center justify-center transition-all duration-500 ${
        darkMode
          ? "bg-gradient-to-b from-[#200052] to-[#0E100F] text-[#FBFAF9]"
          : "bg-gradient-to-b from-[#E6E6FA] to-[#F0F0F0] text-[#0E100F]"
      } p-6`}
    >
      <img
        src="/monad-logo.png"
        alt="Monad Logo"
        className="w-20 h-20 mb-4 opacity-90 animate-fade-in"
      />
      <h1 className="text-4xl sm:text-5xl font-extrabold mb-2 text-[#836EF9] text-center leading-tight">
        Monad Wallet Tool
      </h1>
      <p className="text-sm opacity-80 mb-6 text-center">
        View wallet info and send MON to multiple addresses or domain names (.mon, .chog)
      </p>

      <div
        className={`${
          darkMode ? "bg-[#0E100F]/60" : "bg-white/60"
        } backdrop-blur-lg border border-[#836EF9]/30 rounded-2xl p-6 w-80 shadow-lg flex flex-col items-center transition-all`}
      >
        <button
          onClick={connectWallet}
          className="mb-4 w-full bg-[#836EF9]/40 hover:bg-[#836EF9]/60 py-2 rounded-lg font-semibold transition-all"
        >
          {connectedWallet
            ? `✅ Connected: ${connectedWallet.slice(0, 6)}...${connectedWallet.slice(-4)}`
            : "🔗 Connect Wallet"}
        </button>

        <input
          type="text"
          placeholder="Paste wallet address or domain (0x... or hunter.mon)"
          value={wallet}
          onChange={(e) => setWallet(e.target.value)}
          className={`p-3 w-full rounded-xl mb-4 focus:outline-none focus:ring-2 focus:ring-[#836EF9] ${
            darkMode ? "bg-[#1A1A1A] text-white" : "bg-white text-black"
          }`}
        />

        <button
          onClick={getBalance}
          disabled={loading}
          className="bg-[#836EF9] hover:bg-[#A0055D] transition-all font-semibold text-white px-6 py-3 rounded-xl w-full shadow-md"
        >
          {loading ? "Loading..." : "Check Wallet"}
        </button>

        {balance !== null && (
          <div className="mt-6 text-center animate-fade-in">
            <div className="text-lg font-medium">
              Balance: <span className="text-[#836EF9]">{displayBalance} MON</span>
            </div>
            <p className="text-sm opacity-80 mt-2">{getDynamicMessage()}</p>
          </div>
        )}

        {connectedWallet && (
          <div className="mt-8 w-full border-t border-[#836EF9]/20 pt-4">
            <h2 className="text-lg font-semibold text-[#836EF9] mb-3 text-center">
              Send MON
            </h2>
            <textarea
              placeholder="Enter wallet addresses or domains (one per line)"
              value={addresses}
              onChange={(e) => setAddresses(e.target.value)}
              className={`w-full p-3 rounded-lg text-sm h-24 resize-none focus:outline-none focus:ring-2 focus:ring-[#836EF9] ${
                darkMode ? "bg-[#1A1A1A] text-white" : "bg-white text-black"
              }`}
            />
            <input
              type="number"
              placeholder="Amount (MON)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`mt-3 w-full p-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#836EF9] ${
                darkMode ? "bg-[#1A1A1A] text-white" : "bg-white text-black"
              }`}
            />

            <label className="flex items-center gap-2 text-sm mt-2">
              <input
                type="checkbox"
                checked={divideMode}
                onChange={() => setDivideMode(!divideMode)}
              />
              Divide total amount between wallets
            </label>

            <button
              onClick={handleSend}
              className="mt-4 bg-[#836EF9] hover:bg-[#A0055D] w-full py-2 rounded-lg text-white font-semibold transition-all"
            >
              🚀 Send
            </button>
          </div>
        )}
      </div>

      <div className="mt-6">
        <button
          onClick={() => setDarkMode(!darkMode)}
          className="text-sm opacity-70 hover:opacity-100 transition-all"
        >
          {darkMode ? "☀️ Light Mode" : "🌙 Dark Mode"}
        </button>
      </div>

      <footer className="mt-10 text-sm opacity-60">
        Built with ❤️ for Monad Mainnet
      </footer>
    </main>
  );
}
